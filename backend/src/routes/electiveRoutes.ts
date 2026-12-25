import { Router } from 'express';
import { z } from 'zod';
import { getPool, query } from '../config/database.js';
import { requireAuth, requireCsrfToken, requireRole } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { logAuditEvent } from '../repositories/authRepository.js';
import { getCurrentUserProfile } from '../services/authService.js';
import {
  runElectiveAllocationAlgorithm,
  type AllocatableElective,
  type AllocatableStudent,
} from '../services/electiveAllocator.js';
import { createNotification, notifyUsers } from '../services/notificationHelper.js';
import { buildCsv, handlePgError } from '../utils/helpers.js';

const electiveRouter = Router();
electiveRouter.use(requireAuth);

const electiveSchema = z.object({
  code: z.string().trim().min(2).max(20).transform((v) => v.toUpperCase()),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().min(5).max(800),
  semesterId: z.string().uuid(),
  facultyId: z.string().uuid().optional().nullable(),
  seatCapacity: z.coerce.number().int().min(1).max(500),
  minCgpa: z.coerce.number().min(0).max(10).default(0),
  eligibleDepartmentCodes: z.array(z.string().trim().min(2)).min(1).default(['CSBS', 'CSE', 'IT']),
  registrationOpensAt: z.string().optional().nullable(),
  preferenceDeadline: z.string().min(8),
  maxPreferences: z.coerce.number().int().min(1).max(10).default(3),
  registrationStatus: z
    .enum(['DRAFT', 'OPEN', 'CLOSED', 'ALLOCATED', 'PUBLISHED'])
    .default('OPEN'),
});

const preferencesSchema = z.object({
  semesterId: z.string().uuid(),
  electiveIds: z.array(z.string().uuid()).min(1).max(10),
});

async function loadAllocationInputs(semesterId: string): Promise<{
  electives: AllocatableElective[];
  students: AllocatableStudent[];
}> {
  const [elRes, stuRes, prefRes] = await Promise.all([
    query(
      `SELECT id, code, title, seat_capacity, min_cgpa::float AS min_cgpa, eligible_department_codes
       FROM electives WHERE semester_id = $1 ORDER BY code ASC`,
      [semesterId],
    ),
    query(
      `SELECT s.id AS student_id, s.user_id, s.register_number, u.full_name,
              d.code AS department_code, s.cgpa::float AS cgpa, s.is_elective_eligible
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE s.semester_id = $1 AND u.account_status = 'APPROVED' AND u.is_active = TRUE`,
      [semesterId],
    ),
    query(
      `SELECT student_id, elective_id, preference_rank, submitted_at
       FROM elective_preferences WHERE semester_id = $1 ORDER BY preference_rank ASC`,
      [semesterId],
    ),
  ]);

  const prefMap = new Map<string, AllocatableStudent['preferences']>();
  for (const p of prefRes.rows) {
    const arr = prefMap.get(p.student_id) ?? [];
    arr.push({
      electiveId: p.elective_id,
      preferenceRank: Number(p.preference_rank),
      submittedAt: new Date(p.submitted_at),
    });
    prefMap.set(p.student_id, arr);
  }

  return {
    electives: elRes.rows.map((e) => ({
      id: e.id,
      code: e.code,
      title: e.title,
      seatCapacity: Number(e.seat_capacity),
      minCgpa: Number(e.min_cgpa),
      eligibleDepartmentCodes: e.eligible_department_codes ?? [],
    })),
    students: stuRes.rows.map((s) => ({
      studentId: s.student_id,
      userId: s.user_id,
      registerNumber: s.register_number,
      fullName: s.full_name,
      departmentCode: s.department_code,
      cgpa: Number(s.cgpa),
      isElectiveEligible: Boolean(s.is_elective_eligible),
      preferences: prefMap.get(s.student_id) ?? [],
    })),
  };
}

// -----------------------------------------------------------------------------
// SHARED ELECTIVE LIST (Students, Faculty, Admin)
// -----------------------------------------------------------------------------
electiveRouter.get('/', async (_req, res) => {
  const rows = await query(
    `SELECT e.id, e.code, e.title, e.description, e.semester_id, e.faculty_id,
            e.seat_capacity, e.min_cgpa::float AS min_cgpa, e.eligible_department_codes,
            e.registration_opens_at, e.preference_deadline, e.max_preferences, e.registration_status,
            sem.label AS semester_label,
            u.full_name AS faculty_name, f.employee_code,
            COALESCE((SELECT COUNT(*) FROM elective_allocations ea WHERE ea.elective_id = e.id AND ea.allocation_status <> 'CANCELLED'), 0)::int AS allocated_count,
            COALESCE((SELECT COUNT(*) FROM elective_preferences ep WHERE ep.elective_id = e.id AND ep.preference_rank = 1), 0)::int AS first_choice_count,
            COALESCE((SELECT COUNT(*) FROM waitlists w WHERE w.elective_id = e.id AND w.status = 'WAITING'), 0)::int AS waitlist_count
     FROM electives e
     JOIN semesters sem ON sem.id = e.semester_id
     LEFT JOIN faculty f ON f.id = e.faculty_id
     LEFT JOIN users u ON u.id = f.user_id
     ORDER BY e.code ASC`,
  );
  res.json({ success: true, message: 'Electives loaded.', data: rows.rows });
});

// -----------------------------------------------------------------------------
// STUDENT PREFERENCES & RESULTS
// -----------------------------------------------------------------------------
electiveRouter.get('/my-preferences', requireRole('STUDENT'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const studentId = user.studentProfile?.studentId;
  if (!studentId) {
    res.json({ success: true, message: 'No student profile.', data: { preferences: [], allocation: null, waitlists: [] } });
    return;
  }

  const [prefs, alloc, waitlists] = await Promise.all([
    query(
      `SELECT ep.id, ep.elective_id, ep.preference_rank, ep.submitted_at,
              e.code, e.title, e.preference_deadline, e.registration_status
       FROM elective_preferences ep
       JOIN electives e ON e.id = ep.elective_id
       WHERE ep.student_id = $1
       ORDER BY ep.preference_rank ASC`,
      [studentId],
    ),
    query(
      `SELECT ea.id, ea.elective_id, ea.allocated_rank, ea.allocation_status,
              ea.cgpa_snapshot::float AS cgpa_snapshot, ea.allocated_at,
              e.code, e.title, e.description, u.full_name AS faculty_name
       FROM elective_allocations ea
       JOIN electives e ON e.id = ea.elective_id
       LEFT JOIN faculty f ON f.id = e.faculty_id
       LEFT JOIN users u ON u.id = f.user_id
       WHERE ea.student_id = $1 AND ea.allocation_status <> 'CANCELLED'
       ORDER BY ea.allocated_at DESC
       LIMIT 1`,
      [studentId],
    ),
    query(
      `SELECT w.id, w.elective_id, w.waitlist_position, w.status, e.code, e.title
       FROM waitlists w
       JOIN electives e ON e.id = w.elective_id
       WHERE w.student_id = $1 AND w.status = 'WAITING'
       ORDER BY w.waitlist_position ASC`,
      [studentId],
    ),
  ]);

  res.json({
    success: true,
    message: 'Student elective status loaded.',
    data: {
      preferences: prefs.rows,
      allocation: alloc.rows[0] ?? null,
      waitlists: waitlists.rows,
    },
  });
});

electiveRouter.put(
  '/my-preferences',
  requireRole('STUDENT'),
  requireCsrfToken,
  validateBody(preferencesSchema),
  async (req, res, next) => {
    const user = await getCurrentUserProfile(req.authUser!.id);
    const sp = user.studentProfile;
    if (!sp) {
      next(new AppError(400, 'Student profile not found.'));
      return;
    }
    if (!sp.isElectiveEligible) {
      next(new AppError(403, 'You are not currently eligible to submit elective preferences.'));
      return;
    }

    const { semesterId, electiveIds } = req.body as z.infer<typeof preferencesSchema>;
    if (new Set(electiveIds).size !== electiveIds.length) {
      next(new AppError(400, 'Duplicate electives are not allowed in your preference list.'));
      return;
    }

    // Check configured preference limit from campus_settings (default 3).
    const limitRes = await query<{ setting_value: number }>(
      `SELECT setting_value FROM campus_settings WHERE setting_key = 'elective_preference_limit'`,
    );
    const maxAllowed = Number(limitRes.rows[0]?.setting_value ?? 3);
    if (electiveIds.length > maxAllowed) {
      next(new AppError(400, `You can select at most ${maxAllowed} ranked preferences.`));
      return;
    }

    const elCheck = await query<{
      id: string;
      code: string;
      registration_status: string;
      preference_deadline: Date;
      min_cgpa: string;
      eligible_department_codes: string[];
    }>(
      `SELECT id, code, registration_status, preference_deadline, min_cgpa::text, eligible_department_codes
       FROM electives WHERE id = ANY($1::uuid[]) AND semester_id = $2`,
      [electiveIds, semesterId],
    );
    if (elCheck.rows.length !== electiveIds.length) {
      next(new AppError(400, 'One or more selected electives do not belong to this semester.'));
      return;
    }

    for (const e of elCheck.rows) {
      if (e.registration_status !== 'OPEN') {
        next(new AppError(400, `Registration is closed for ${e.code}.`));
        return;
      }
      if (new Date(e.preference_deadline).getTime() < Date.now()) {
        next(new AppError(400, `Submission deadline has passed for ${e.code}.`));
        return;
      }
      if (sp.cgpa < Number(e.min_cgpa)) {
        next(new AppError(400, `Minimum CGPA ${Number(e.min_cgpa).toFixed(2)} required for ${e.code}.`));
        return;
      }
      if (
        e.eligible_department_codes.length > 0 &&
        !e.eligible_department_codes.includes(sp.departmentCode)
      ) {
        next(new AppError(400, `Department ${sp.departmentCode} is not eligible for ${e.code}.`));
        return;
      }
    }

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `DELETE FROM elective_preferences WHERE student_id = $1 AND semester_id = $2`,
        [sp.studentId, semesterId],
      );
      for (let i = 0; i < electiveIds.length; i += 1) {
        await client.query(
          `INSERT INTO elective_preferences (student_id, semester_id, elective_id, preference_rank, submitted_at)
           VALUES ($1, $2, $3, $4, NOW())`,
          [sp.studentId, semesterId, electiveIds[i], i + 1],
        );
      }
      await client.query('COMMIT');
      res.json({ success: true, message: 'Elective preferences submitted successfully.', data: null });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
);

// -----------------------------------------------------------------------------
// ADMIN ELECTIVE CRUD + ALLOCATION ENGINE + WAITLIST PROMOTION + CSV
// -----------------------------------------------------------------------------
electiveRouter.post('/', requireRole('ADMIN'), requireCsrfToken, validateBody(electiveSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof electiveSchema>;
  try {
    const r = await query(
      `INSERT INTO electives (
         code, title, description, semester_id, faculty_id, seat_capacity, min_cgpa,
         eligible_department_codes, registration_opens_at, preference_deadline, max_preferences, registration_status
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [
        b.code,
        b.title,
        b.description,
        b.semesterId,
        b.facultyId ?? null,
        b.seatCapacity,
        b.minCgpa,
        b.eligibleDepartmentCodes,
        b.registrationOpensAt ?? null,
        b.preferenceDeadline,
        b.maxPreferences,
        b.registrationStatus,
      ],
    );
    if (b.registrationStatus === 'OPEN') {
      const studentUsers = await query<{ user_id: string }>(
        `SELECT s.user_id FROM students s JOIN departments d ON d.id = s.department_id
         WHERE s.semester_id = $1 AND d.code = ANY($2::text[])`,
        [b.semesterId, b.eligibleDepartmentCodes],
      );
      await notifyUsers(
        studentUsers.rows.map((u) => u.user_id),
        {
          title: 'Elective Registration Open',
          message: `${b.code} — ${b.title} is now open for preference ranking.`,
          type: 'ELECTIVE',
          relatedUrl: '/student/electives',
        },
      );
    }
    res.status(201).json({ success: true, message: 'Elective created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create elective.');
    next(new AppError(mapped.status, mapped.message));
  }
});

electiveRouter.patch('/:id', requireRole('ADMIN'), requireCsrfToken, validateBody(electiveSchema.partial()), async (req, res, next) => {
  const b = req.body as Partial<z.infer<typeof electiveSchema>>;
  try {
    const r = await query(
      `UPDATE electives
       SET code = COALESCE($1, code),
           title = COALESCE($2, title),
           description = COALESCE($3, description),
           faculty_id = COALESCE($4, faculty_id),
           seat_capacity = COALESCE($5, seat_capacity),
           min_cgpa = COALESCE($6, min_cgpa),
           eligible_department_codes = COALESCE($7, eligible_department_codes),
           preference_deadline = COALESCE($8, preference_deadline),
           max_preferences = COALESCE($9, max_preferences),
           registration_status = COALESCE($10, registration_status)
       WHERE id = $11 RETURNING *`,
      [
        b.code ?? null,
        b.title ?? null,
        b.description ?? null,
        b.facultyId ?? null,
        b.seatCapacity ?? null,
        b.minCgpa ?? null,
        b.eligibleDepartmentCodes ?? null,
        b.preferenceDeadline ?? null,
        b.maxPreferences ?? null,
        b.registrationStatus ?? null,
        String(req.params.id),
      ],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Elective not found.'));
      return;
    }
    res.json({ success: true, message: 'Elective updated.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to update elective.');
    next(new AppError(mapped.status, mapped.message));
  }
});

electiveRouter.get('/admin/allocations', requireRole('ADMIN'), async (req, res) => {
  const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
  const params: unknown[] = [];
  let where = '';
  if (semesterId) {
    params.push(semesterId);
    where = 'WHERE ea.semester_id = $1';
  }
  const [allocs, waits, prefs] = await Promise.all([
    query(
      `SELECT ea.id, ea.student_id, ea.elective_id, ea.allocated_rank, ea.allocation_status,
              ea.cgpa_snapshot::float AS cgpa_snapshot, ea.allocated_at,
              s.register_number, u.full_name AS student_name, d.code AS department_code,
              e.code AS elective_code, e.title AS elective_title
       FROM elective_allocations ea
       JOIN students s ON s.id = ea.student_id
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       JOIN electives e ON e.id = ea.elective_id
       ${where}
       ORDER BY e.code ASC, ea.cgpa_snapshot DESC`,
      params,
    ),
    query(
      `SELECT w.id, w.waitlist_position, w.status, s.register_number, u.full_name AS student_name,
              d.code AS department_code, s.cgpa::float AS cgpa,
              e.code AS elective_code, e.title AS elective_title
       FROM waitlists w
       JOIN students s ON s.id = w.student_id
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       JOIN electives e ON e.id = w.elective_id
       ${semesterId ? 'WHERE w.semester_id = $1' : ''}
       ORDER BY e.code ASC, w.waitlist_position ASC`,
      params,
    ),
    query(
      `SELECT ep.id, s.register_number, u.full_name AS student_name, s.cgpa::float AS cgpa,
              d.code AS department_code, e.code AS elective_code, e.title AS elective_title,
              ep.preference_rank, ep.submitted_at
       FROM elective_preferences ep
       JOIN students s ON s.id = ep.student_id
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       JOIN electives e ON e.id = ep.elective_id
       ${semesterId ? 'WHERE ep.semester_id = $1' : ''}
       ORDER BY s.cgpa DESC, ep.submitted_at ASC, ep.preference_rank ASC`,
      params,
    ),
  ]);

  res.json({
    success: true,
    message: 'Allocation overview loaded.',
    data: { allocations: allocs.rows, waitlists: waits.rows, preferences: prefs.rows },
  });
});

electiveRouter.post('/admin/preview', requireRole('ADMIN'), requireCsrfToken, async (req, res, next) => {
  const semesterId = typeof req.body?.semesterId === 'string' ? req.body.semesterId : '';
  if (!semesterId) {
    next(new AppError(400, 'semesterId is required.'));
    return;
  }
  const { electives, students } = await loadAllocationInputs(semesterId);
  const result = runElectiveAllocationAlgorithm(electives, students);
  res.json({ success: true, message: 'Allocation preview calculated (not saved yet).', data: result });
});

electiveRouter.post('/admin/run', requireRole('ADMIN'), requireCsrfToken, async (req, res, next) => {
  const semesterId = typeof req.body?.semesterId === 'string' ? req.body.semesterId : '';
  if (!semesterId) {
    next(new AppError(400, 'semesterId is required.'));
    return;
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    // Lock elective rows for this semester to prevent concurrent overbooking.
    await client.query(`SELECT id FROM electives WHERE semester_id = $1 FOR UPDATE`, [semesterId]);

    const { electives, students } = await loadAllocationInputs(semesterId);
    const result = runElectiveAllocationAlgorithm(electives, students);

    // Replace previous draft/allocated results idempotently for this semester round.
    await client.query(`DELETE FROM elective_allocations WHERE semester_id = $1`, [semesterId]);
    await client.query(`DELETE FROM waitlists WHERE semester_id = $1`, [semesterId]);

    for (const a of result.allocations) {
      await client.query(
        `INSERT INTO elective_allocations (student_id, semester_id, elective_id, allocated_rank, allocation_status, cgpa_snapshot)
         VALUES ($1, $2, $3, $4, 'ALLOCATED', $5)`,
        [a.studentId, semesterId, a.electiveId, a.allocatedRank, a.cgpaSnapshot],
      );
    }

    for (const w of result.waitlists) {
      await client.query(
        `INSERT INTO waitlists (student_id, semester_id, elective_id, waitlist_position, status)
         VALUES ($1, $2, $3, $4, 'WAITING')`,
        [w.studentId, semesterId, w.electiveId, w.waitlistPosition],
      );
    }

    await client.query(
      `UPDATE electives SET registration_status = 'ALLOCATED' WHERE semester_id = $1 AND registration_status IN ('OPEN', 'CLOSED')`,
      [semesterId],
    );

    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'ELECTIVE_ALLOCATION_RUN',
      entityType: 'SEMESTER',
      entityId: semesterId,
      metadata: {
        allocated: result.allocations.length,
        waitlisted: result.waitlists.length,
        unallocated: result.unallocated.length,
      },
    });
    res.json({
      success: true,
      message: `Allocation complete: ${result.allocations.length} allocated, ${result.waitlists.length} waitlisted.`,
      data: result,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

electiveRouter.post('/admin/publish', requireRole('ADMIN'), requireCsrfToken, async (req, res, next) => {
  const semesterId = typeof req.body?.semesterId === 'string' ? req.body.semesterId : '';
  if (!semesterId) {
    next(new AppError(400, 'semesterId is required.'));
    return;
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE elective_allocations SET allocation_status = 'PUBLISHED' WHERE semester_id = $1 AND allocation_status = 'ALLOCATED'`,
      [semesterId],
    );
    await client.query(
      `UPDATE electives SET registration_status = 'PUBLISHED' WHERE semester_id = $1`,
      [semesterId],
    );

    const allocUsers = await client.query<{ user_id: string; code: string; title: string }>(
      `SELECT s.user_id, e.code, e.title
       FROM elective_allocations ea
       JOIN students s ON s.id = ea.student_id
       JOIN electives e ON e.id = ea.elective_id
       WHERE ea.semester_id = $1 AND ea.allocation_status IN ('PUBLISHED', 'WAITLIST_PROMOTED')`,
      [semesterId],
    );
    for (const u of allocUsers.rows) {
      await createNotification(
        {
          userId: u.user_id,
          title: 'Elective Allocation Published',
          message: `You have been allocated ${u.code} — ${u.title}.`,
          type: 'ELECTIVE',
          relatedUrl: '/student/allocations',
        },
        client,
      );
    }

    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'ELECTIVE_RESULTS_PUBLISHED',
      entityType: 'SEMESTER',
      entityId: semesterId,
    });
    res.json({ success: true, message: 'Elective allocation results published and students notified.', data: null });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

// Cancel an allocation and automatically promote the next eligible waitlisted student
electiveRouter.post('/admin/allocations/:id/cancel', requireRole('ADMIN'), requireCsrfToken, async (req, res, next) => {
  const allocId = String(req.params.id);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const aRes = await client.query<{
      id: string;
      elective_id: string;
      semester_id: string;
      student_id: string;
    }>(`SELECT id, elective_id, semester_id, student_id FROM elective_allocations WHERE id = $1 FOR UPDATE`, [
      allocId,
    ]);
    if (aRes.rows.length === 0) {
      await client.query('ROLLBACK');
      next(new AppError(404, 'Allocation not found.'));
      return;
    }
    const alloc = aRes.rows[0];
    await client.query(`UPDATE elective_allocations SET allocation_status = 'CANCELLED' WHERE id = $1`, [allocId]);

    // Lock waitlist and promote earliest eligible student.
    const nextWait = await client.query<{
      id: string;
      student_id: string;
      user_id: string;
      cgpa: string;
      code: string;
      title: string;
    }>(
      `SELECT w.id, w.student_id, s.user_id, s.cgpa::text, e.code, e.title
       FROM waitlists w
       JOIN students s ON s.id = w.student_id
       JOIN electives e ON e.id = w.elective_id
       WHERE w.elective_id = $1 AND w.status = 'WAITING' AND s.is_elective_eligible = TRUE
         AND NOT EXISTS (
           SELECT 1 FROM elective_allocations ea
           WHERE ea.student_id = w.student_id AND ea.semester_id = w.semester_id AND ea.allocation_status <> 'CANCELLED'
         )
       ORDER BY w.waitlist_position ASC
       LIMIT 1
       FOR UPDATE OF w`,
      [alloc.elective_id],
    );

    let promotedStudentId: string | null = null;
    if (nextWait.rows.length > 0) {
      const nw = nextWait.rows[0];
      promotedStudentId = nw.student_id;
      await client.query(`UPDATE waitlists SET status = 'PROMOTED' WHERE id = $1`, [nw.id]);
      await client.query(
        `INSERT INTO elective_allocations (student_id, semester_id, elective_id, allocation_status, cgpa_snapshot)
         VALUES ($1, $2, $3, 'WAITLIST_PROMOTED', $4)
         ON CONFLICT (student_id, semester_id)
         DO UPDATE SET elective_id = EXCLUDED.elective_id, allocation_status = 'WAITLIST_PROMOTED', cgpa_snapshot = EXCLUDED.cgpa_snapshot`,
        [nw.student_id, alloc.semester_id, alloc.elective_id, Number(nw.cgpa)],
      );
      await createNotification(
        {
          userId: nw.user_id,
          title: 'Waitlist Promotion!',
          message: `Good news! A seat opened up and you have been allocated ${nw.code} — ${nw.title}.`,
          type: 'ELECTIVE',
          relatedUrl: '/student/allocations',
        },
        client,
      );
    }

    await client.query('COMMIT');
    res.json({
      success: true,
      message: promotedStudentId
        ? 'Allocation cancelled and next waitlisted student automatically promoted.'
        : 'Allocation cancelled (no eligible students waiting).',
      data: { promotedStudentId },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

electiveRouter.get('/admin/export/csv', requireRole('ADMIN'), async (_req, res) => {
  const rows = await query(
    `SELECT s.register_number, u.full_name, d.code AS dept, ea.cgpa_snapshot::text,
            e.code AS elective_code, e.title, ea.allocated_rank, ea.allocation_status
     FROM elective_allocations ea
     JOIN students s ON s.id = ea.student_id
     JOIN users u ON u.id = s.user_id
     JOIN departments d ON d.id = s.department_id
     JOIN electives e ON e.id = ea.elective_id
     ORDER BY e.code ASC, ea.cgpa_snapshot DESC`,
  );
  const csv = buildCsv(
    ['Register No', 'Student', 'Department', 'CGPA', 'Elective Code', 'Elective Title', 'Preference Rank', 'Status'],
    rows.rows.map((r) => [
      r.register_number,
      r.full_name,
      r.dept,
      r.cgpa_snapshot,
      r.elective_code,
      r.title,
      r.allocated_rank ?? '',
      r.allocation_status,
    ]),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="elective-allocations.csv"');
  res.send(csv);
});

export default electiveRouter;
