import { Router } from 'express';
import { z } from 'zod';
import { getPool, query } from '../config/database.js';
import { requireAuth, requireCsrfToken, requireRole } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { logAuditEvent } from '../repositories/authRepository.js';
import { createNotification, notifyUsers } from '../services/notificationHelper.js';
import { buildCsv, handlePgError, slugify } from '../utils/helpers.js';

const eventRouter = Router();
eventRouter.use(requireAuth);

const eventSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(2000),
  category: z.enum(['Technical', 'Cultural', 'Sports', 'Workshop', 'Hackathon', 'Seminar', 'Bootcamp', 'Competition']),
  organizerName: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(150),
  imageUrl: z.string().trim().url().optional().nullable().or(z.literal('')),
  startAt: z.string().min(8),
  endAt: z.string().min(8),
  registrationDeadline: z.string().min(8),
  maxParticipants: z.coerce.number().int().min(1).max(10000),
  clubId: z.string().uuid().optional().nullable(),
  status: z.enum(['DRAFT', 'UPCOMING', 'COMPLETED', 'CANCELLED']).default('UPCOMING'),
});

const attendanceSchema = z.object({
  status: z.enum(['REGISTERED', 'ATTENDED', 'CANCELLED']),
});

eventRouter.get('/', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const where: string[] = [];
  const params: unknown[] = [req.authUser!.id];

  if (search) {
    params.push(`%${search}%`);
    where.push(`(e.title ILIKE $${params.length} OR e.description ILIKE $${params.length} OR e.venue ILIKE $${params.length})`);
  }
  if (category) {
    params.push(category);
    where.push(`e.category = $${params.length}`);
  }
  if (status) {
    params.push(status);
    where.push(`e.status = $${params.length}`);
  }
  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const rows = await query(
    `SELECT e.id, e.title, e.slug, e.description, e.category, e.organizer_name, e.organizer_user_id,
            e.venue, e.image_url, e.start_at, e.end_at, e.registration_deadline,
            e.max_participants, e.status, e.club_id, cl.name AS club_name,
            COALESCE((SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('REGISTERED', 'ATTENDED')), 0)::int AS registered_count,
            (SELECT er.status FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = $1 LIMIT 1) AS my_registration_status
     FROM events e
     LEFT JOIN clubs cl ON cl.id = e.club_id
     ${whereClause}
     ORDER BY e.status = 'UPCOMING' DESC, e.start_at ASC`,
    params,
  );
  res.json({ success: true, message: 'Events loaded.', data: rows.rows });
});

eventRouter.get('/my-registrations', async (req, res) => {
  const rows = await query(
    `SELECT er.id, er.event_id, er.status, er.registered_at, er.cancelled_at,
            e.title, e.category, e.venue, e.start_at, e.end_at, e.organizer_name, e.status AS event_status
     FROM event_registrations er
     JOIN events e ON e.id = er.event_id
     WHERE er.user_id = $1
     ORDER BY e.start_at DESC`,
    [req.authUser!.id],
  );
  res.json({ success: true, message: 'My registrations loaded.', data: rows.rows });
});

eventRouter.post('/', requireRole('ADMIN', 'FACULTY'), requireCsrfToken, validateBody(eventSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof eventSchema>;
  if (new Date(b.endAt) <= new Date(b.startAt)) {
    next(new AppError(400, 'End time must be after start time.'));
    return;
  }
  if (new Date(b.registrationDeadline) > new Date(b.startAt)) {
    next(new AppError(400, 'Registration deadline must be on or before event start time.'));
    return;
  }
  const slug = `${slugify(b.title)}-${Date.now().toString(36).slice(-4)}`;
  try {
    const r = await query(
      `INSERT INTO events (title, slug, description, category, organizer_name, organizer_user_id, venue, image_url, start_at, end_at, registration_deadline, max_participants, club_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        b.title,
        slug,
        b.description,
        b.category,
        b.organizerName,
        req.authUser!.id,
        b.venue,
        b.imageUrl || null,
        b.startAt,
        b.endAt,
        b.registrationDeadline,
        b.maxParticipants,
        b.clubId ?? null,
        b.status,
      ],
    );
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'EVENT_CREATED',
      entityType: 'EVENT',
      entityId: r.rows[0].id,
      metadata: { title: b.title },
    });
    res.status(201).json({ success: true, message: 'Event created successfully.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create event.');
    next(new AppError(mapped.status, mapped.message));
  }
});

eventRouter.patch('/:id', requireRole('ADMIN', 'FACULTY'), requireCsrfToken, validateBody(eventSchema.partial()), async (req, res, next) => {
  const b = req.body as Partial<z.infer<typeof eventSchema>>;
  const id = String(req.params.id);
  try {
    const r = await query(
      `UPDATE events
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           category = COALESCE($3, category),
           organizer_name = COALESCE($4, organizer_name),
           venue = COALESCE($5, venue),
           image_url = COALESCE($6, image_url),
           start_at = COALESCE($7, start_at),
           end_at = COALESCE($8, end_at),
           registration_deadline = COALESCE($9, registration_deadline),
           max_participants = COALESCE($10, max_participants),
           status = COALESCE($11, status)
       WHERE id = $12 RETURNING *`,
      [
        b.title ?? null,
        b.description ?? null,
        b.category ?? null,
        b.organizerName ?? null,
        b.venue ?? null,
        b.imageUrl === '' ? null : (b.imageUrl ?? null),
        b.startAt ?? null,
        b.endAt ?? null,
        b.registrationDeadline ?? null,
        b.maxParticipants ?? null,
        b.status ?? null,
        id,
      ],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Event not found.'));
      return;
    }
    if (b.status === 'CANCELLED') {
      const regUsers = await query<{ user_id: string }>(
        `SELECT user_id FROM event_registrations WHERE event_id = $1 AND status = 'REGISTERED'`,
        [id],
      );
      await notifyUsers(
        regUsers.rows.map((u) => u.user_id),
        {
          title: 'Event Cancelled',
          message: `"${r.rows[0].title}" has been cancelled by the organizer.`,
          type: 'EVENT',
          relatedUrl: '/student/registrations',
        },
      );
    }
    res.json({ success: true, message: 'Event updated.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to update event.');
    next(new AppError(mapped.status, mapped.message));
  }
});

// Transaction-safe event registration (blocks duplicates, late signups, overbooking)
eventRouter.post('/:id/register', requireCsrfToken, async (req, res, next) => {
  const eventId = String(req.params.id);
  const userId = req.authUser!.id;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const evRes = await client.query<{
      id: string;
      title: string;
      status: string;
      registration_deadline: Date;
      max_participants: number;
    }>(
      `SELECT id, title, status, registration_deadline, max_participants FROM events WHERE id = $1 FOR UPDATE`,
      [eventId],
    );
    if (evRes.rows.length === 0) {
      await client.query('ROLLBACK');
      next(new AppError(404, 'Event not found.'));
      return;
    }
    const ev = evRes.rows[0];
    if (ev.status !== 'UPCOMING') {
      await client.query('ROLLBACK');
      next(new AppError(400, 'Registration is only open for upcoming events.'));
      return;
    }
    if (new Date(ev.registration_deadline).getTime() < Date.now()) {
      await client.query('ROLLBACK');
      next(new AppError(400, 'The registration deadline for this event has passed.'));
      return;
    }

    const existing = await client.query<{ status: string }>(
      `SELECT status FROM event_registrations WHERE event_id = $1 AND user_id = $2`,
      [eventId, userId],
    );
    if (existing.rows[0]?.status === 'REGISTERED' || existing.rows[0]?.status === 'ATTENDED') {
      await client.query('ROLLBACK');
      next(new AppError(409, 'You are already registered for this event.'));
      return;
    }

    const countRes = await client.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM event_registrations WHERE event_id = $1 AND status IN ('REGISTERED', 'ATTENDED')`,
      [eventId],
    );
    if (Number(countRes.rows[0]?.total ?? 0) >= ev.max_participants) {
      await client.query('ROLLBACK');
      next(new AppError(409, 'This event has reached maximum participant capacity.'));
      return;
    }

    await client.query(
      `INSERT INTO event_registrations (event_id, user_id, status, registered_at, cancelled_at)
       VALUES ($1, $2, 'REGISTERED', NOW(), NULL)
       ON CONFLICT (event_id, user_id)
       DO UPDATE SET status = 'REGISTERED', registered_at = NOW(), cancelled_at = NULL`,
      [eventId, userId],
    );

    await createNotification(
      {
        userId,
        title: 'Event Registration Confirmed',
        message: `Your seat for "${ev.title}" is confirmed.`,
        type: 'EVENT',
        relatedUrl: '/student/registrations',
      },
      client,
    );

    await client.query('COMMIT');
    res.status(201).json({ success: true, message: `Registered for "${ev.title}".`, data: null });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

eventRouter.post('/:id/cancel', requireCsrfToken, async (req, res, next) => {
  const r = await query(
    `UPDATE event_registrations
     SET status = 'CANCELLED', cancelled_at = NOW()
     WHERE event_id = $1 AND user_id = $2 AND status = 'REGISTERED'
     RETURNING id`,
    [String(req.params.id), req.authUser!.id],
  );
  if (r.rows.length === 0) {
    next(new AppError(404, 'No active registration found to cancel.'));
    return;
  }
  res.json({ success: true, message: 'Event registration cancelled.', data: null });
});

eventRouter.get('/:id/participants', requireRole('ADMIN', 'FACULTY'), async (req, res) => {
  const rows = await query(
    `SELECT er.id, er.user_id, er.status, er.registered_at,
            u.full_name, u.email, u.role,
            s.register_number, d.code AS department_code
     FROM event_registrations er
     JOIN users u ON u.id = er.user_id
     LEFT JOIN students s ON s.user_id = u.id
     LEFT JOIN departments d ON d.id = s.department_id
     WHERE er.event_id = $1
     ORDER BY er.registered_at ASC`,
    [String(req.params.id)],
  );
  res.json({ success: true, message: 'Participants fetched.', data: rows.rows });
});

eventRouter.patch(
  '/:id/participants/:regId',
  requireRole('ADMIN', 'FACULTY'),
  requireCsrfToken,
  validateBody(attendanceSchema),
  async (req, res, next) => {
    const { status } = req.body as z.infer<typeof attendanceSchema>;
    const r = await query(
      `UPDATE event_registrations SET status = $1 WHERE id = $2 AND event_id = $3 RETURNING id`,
      [status, String(req.params.regId), String(req.params.id)],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Registration record not found.'));
      return;
    }
    res.json({ success: true, message: 'Attendance status updated.', data: { id: r.rows[0].id } });
  },
);

eventRouter.get('/:id/participants/export/csv', requireRole('ADMIN', 'FACULTY'), async (req, res) => {
  const rows = await query(
    `SELECT u.full_name, u.email, s.register_number, d.code AS dept, er.status, er.registered_at
     FROM event_registrations er
     JOIN users u ON u.id = er.user_id
     LEFT JOIN students s ON s.user_id = u.id
     LEFT JOIN departments d ON d.id = s.department_id
     WHERE er.event_id = $1
     ORDER BY er.registered_at ASC`,
    [String(req.params.id)],
  );
  const csv = buildCsv(
    ['Full Name', 'Email', 'Register No', 'Department', 'Status', 'Registered At'],
    rows.rows.map((r) => [
      r.full_name,
      r.email,
      r.register_number ?? '',
      r.dept ?? '',
      r.status,
      new Date(r.registered_at).toISOString(),
    ]),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="event-participants.csv"');
  res.send(csv);
});

export default eventRouter;
