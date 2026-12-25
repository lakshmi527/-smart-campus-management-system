import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth, requireCsrfToken, requireRole } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { createNotification } from '../services/notificationHelper.js';
import { handlePgError, slugify } from '../utils/helpers.js';

const clubRouter = Router();
clubRouter.use(requireAuth);

const clubSchema = z.object({
  name: z.string().trim().min(3).max(120),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().min(8).max(1000),
  facultyCoordinatorId: z.string().uuid().optional().nullable(),
  meetingSchedule: z.string().trim().max(120).optional().nullable(),
  isActive: z.boolean().default(true),
});

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(5).max(1000),
});

const membershipReviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
});

clubRouter.get('/', async (req, res) => {
  const rows = await query(
    `SELECT c.id, c.name, c.slug, c.category, c.description, c.meeting_schedule, c.is_active,
            c.faculty_coordinator_id, u.full_name AS coordinator_name,
            COALESCE((SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'APPROVED'), 0)::int AS member_count,
            (SELECT cm.status FROM club_memberships cm WHERE cm.club_id = c.id AND cm.user_id = $1 LIMIT 1) AS my_status,
            (SELECT cm.member_role FROM club_memberships cm WHERE cm.club_id = c.id AND cm.user_id = $1 LIMIT 1) AS my_role
     FROM clubs c
     LEFT JOIN faculty f ON f.id = c.faculty_coordinator_id
     LEFT JOIN users u ON u.id = f.user_id
     ORDER BY c.name ASC`,
    [req.authUser!.id],
  );
  res.json({ success: true, message: 'Clubs loaded.', data: rows.rows });
});

clubRouter.post('/', requireRole('ADMIN'), requireCsrfToken, validateBody(clubSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof clubSchema>;
  try {
    const r = await query(
      `INSERT INTO clubs (name, slug, category, description, faculty_coordinator_id, meeting_schedule, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [b.name, slugify(b.name), b.category, b.description, b.facultyCoordinatorId ?? null, b.meetingSchedule ?? null, b.isActive],
    );
    res.status(201).json({ success: true, message: 'Club created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create club.');
    next(new AppError(mapped.status, mapped.message));
  }
});

clubRouter.post('/:id/join', requireCsrfToken, async (req, res, next) => {
  const clubId = String(req.params.id);
  const club = await query<{ id: string; name: string }>(`SELECT id, name FROM clubs WHERE id = $1 AND is_active = TRUE`, [clubId]);
  if (club.rows.length === 0) {
    next(new AppError(404, 'Club not found or inactive.'));
    return;
  }
  const initialStatus = req.authUser!.role === 'STUDENT' ? 'PENDING' : 'APPROVED';
  await query(
    `INSERT INTO club_memberships (club_id, user_id, member_role, status, joined_at)
     VALUES ($1, $2, 'MEMBER', $3, NOW())
     ON CONFLICT (club_id, user_id)
     DO UPDATE SET status = CASE WHEN club_memberships.status = 'APPROVED' THEN 'APPROVED' ELSE $3 END`,
    [clubId, req.authUser!.id, initialStatus],
  );
  res.status(201).json({
    success: true,
    message:
      initialStatus === 'PENDING'
        ? `Membership request sent to ${club.rows[0].name}.`
        : `Joined ${club.rows[0].name}.`,
    data: { status: initialStatus },
  });
});

clubRouter.delete('/:id/leave', requireCsrfToken, async (req, res) => {
  await query(`DELETE FROM club_memberships WHERE club_id = $1 AND user_id = $2`, [
    String(req.params.id),
    req.authUser!.id,
  ]);
  res.json({ success: true, message: 'Left club successfully.', data: null });
});

clubRouter.get('/:id/members', requireRole('ADMIN', 'FACULTY'), async (req, res) => {
  const rows = await query(
    `SELECT cm.id, cm.user_id, cm.member_role, cm.status, cm.joined_at,
            u.full_name, u.email, u.role, s.register_number, d.code AS department_code
     FROM club_memberships cm
     JOIN users u ON u.id = cm.user_id
     LEFT JOIN students s ON s.user_id = u.id
     LEFT JOIN departments d ON d.id = s.department_id
     WHERE cm.club_id = $1
     ORDER BY cm.status = 'PENDING' DESC, u.full_name ASC`,
    [String(req.params.id)],
  );
  res.json({ success: true, message: 'Club members fetched.', data: rows.rows });
});

clubRouter.patch(
  '/:id/members/:membershipId',
  requireRole('ADMIN', 'FACULTY'),
  requireCsrfToken,
  validateBody(membershipReviewSchema),
  async (req, res, next) => {
    const { status } = req.body as z.infer<typeof membershipReviewSchema>;
    const r = await query<{ user_id: string; club_name: string }>(
      `UPDATE club_memberships cm
       SET status = $1
       FROM clubs c
       WHERE cm.id = $2 AND cm.club_id = $3 AND c.id = cm.club_id
       RETURNING cm.user_id, c.name AS club_name`,
      [status, String(req.params.membershipId), String(req.params.id)],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Membership request not found.'));
      return;
    }
    await createNotification({
      userId: r.rows[0].user_id,
      title: `Club Membership ${status === 'APPROVED' ? 'Approved' : 'Update'}`,
      message: `Your membership request for ${r.rows[0].club_name} was ${status.toLowerCase()}.`,
      type: 'CLUB',
      relatedUrl: '/student/clubs',
    });
    res.json({ success: true, message: `Membership ${status.toLowerCase()}.`, data: null });
  },
);

clubRouter.get('/:id/announcements', async (req, res) => {
  const rows = await query(
    `SELECT a.id, a.title, a.body, a.created_at, u.full_name AS author_name
     FROM club_announcements a
     LEFT JOIN users u ON u.id = a.author_user_id
     WHERE a.club_id = $1
     ORDER BY a.created_at DESC
     LIMIT 20`,
    [String(req.params.id)],
  );
  res.json({ success: true, message: 'Club announcements loaded.', data: rows.rows });
});

clubRouter.post(
  '/:id/announcements',
  requireRole('ADMIN', 'FACULTY'),
  requireCsrfToken,
  validateBody(announcementSchema),
  async (req, res) => {
    const b = req.body as z.infer<typeof announcementSchema>;
    const r = await query(
      `INSERT INTO club_announcements (club_id, author_user_id, title, body)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [String(req.params.id), req.authUser!.id, b.title, b.body],
    );
    res.status(201).json({ success: true, message: 'Announcement posted.', data: r.rows[0] });
  },
);

export default clubRouter;
