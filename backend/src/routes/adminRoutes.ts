import bcrypt from 'bcrypt';
import { Router } from 'express';
import { z } from 'zod';
import { getPool, query } from '../config/database.js';
import { requireAuth, requireCsrfToken, requireRole } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { logAuditEvent } from '../repositories/authRepository.js';
import { createNotification } from '../services/notificationHelper.js';
import { buildCsv, handlePgError, parsePagination } from '../utils/helpers.js';

const adminRouter = Router();

// All routes inside /api/admin require authenticated ADMIN role.
adminRouter.use(requireAuth, requireRole('ADMIN'));

// -----------------------------------------------------------------------------
// Validation Schemas
// -----------------------------------------------------------------------------
const createStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  phone: z.string().trim().max(20).optional().nullable(),
  password: z.string().min(8).max(72),
  registerNumber: z.string().trim().min(4).max(30).transform((v) => v.toUpperCase()),
  departmentId: z.string().uuid(),
  semesterId: z.string().uuid(),
  sectionId: z.string().uuid(),
  admissionYear: z.coerce.number().int().min(2000).max(2100).default(new Date().getFullYear()),
  cgpa: z.coerce.number().min(0).max(10).default(0),
  isElectiveEligible: z.boolean().default(true),
});

const updateStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  departmentId: z.string().uuid().optional(),
  semesterId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  cgpa: z.coerce.number().min(0).max(10).optional(),
  isElectiveEligible: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const rejectSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});

const createFacultySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  phone: z.string().trim().max(20).optional().nullable(),
  password: z.string().min(8).max(72),
  employeeCode: z.string().trim().min(3).max(30).transform((v) => v.toUpperCase()),
  departmentId: z.string().uuid(),
  designation: z.string().trim().min(2).max(80),
  specialization: z.string().trim().max(150).optional().nullable(),
  maxWeeklyHours: z.coerce.number().int().min(1).max(40).default(18),
});

const updateFacultySchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  departmentId: z.string().uuid().optional(),
  designation: z.string().trim().min(2).max(80).optional(),
  specialization: z.string().trim().max(150).optional().nullable(),
  maxWeeklyHours: z.coerce.number().int().min(1).max(40).optional(),
  isActive: z.boolean().optional(),
});

const departmentSchema = z.object({
  code: z.string().trim().min(2).max(15).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().max(500).optional().nullable(),
  hodUserId: z.string().uuid().optional().nullable(),
});

const subjectSchema = z.object({
  code: z.string().trim().min(2).max(20).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(150),
  departmentId: z.string().uuid(),
  semesterId: z.string().uuid(),
  subjectType: z.enum(['THEORY', 'LAB', 'ELECTIVE']),
  credits: z.coerce.number().min(0.5).max(10),
  weeklyHours: z.coerce.number().int().min(1).max(12),
  requiresConsecutivePeriods: z.boolean().default(false),
  consecutiveLength: z.coerce.number().int().min(1).max(4).default(1),
  assignedFacultyId: z.string().uuid().optional().nullable(),
});

const classroomSchema = z.object({
  roomCode: z.string().trim().min(2).max(20).transform((v) => v.toUpperCase()),
  building: z.string().trim().min(2).max(80),
  floorNumber: z.coerce.number().int().min(-2).max(30).default(0),
  roomType: z.enum(['LECTURE', 'LAB', 'SEMINAR_HALL']),
  capacity: z.coerce.number().int().min(1).max(1000),
  hasProjector: z.boolean().default(true),
  isActive: z.boolean().default(true),
  departmentId: z.string().uuid().optional().nullable(),
});

const semesterSchema = z.object({
  academicYear: z.string().trim().min(4).max(20),
  semesterNumber: z.coerce.number().int().min(1).max(8),
  label: z.string().trim().min(2).max(60),
  startDate: z.string().trim().min(8),
  endDate: z.string().trim().min(8),
  isCurrent: z.boolean().default(false),
});

const sectionSchema = z.object({
  departmentId: z.string().uuid(),
  semesterId: z.string().uuid(),
  name: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()),
  capacity: z.coerce.number().int().min(1).max(300).default(60),
});

const availabilityUpdateSchema = z.object({
  items: z.array(
    z.object({
      timeSlotId: z.string().uuid(),
      isAvailable: z.boolean(),
      notes: z.string().trim().max(200).optional().nullable(),
    }),
  ),
});

const settingUpdateSchema = z.object({
  settingValue: z.unknown(),
  description: z.string().trim().max(300).optional(),
});

// -----------------------------------------------------------------------------
// STUDENTS CRUD + Approvals + CSV Export
// -----------------------------------------------------------------------------
adminRouter.get('/students', async (req, res) => {
  const { page, limit, offset, search } = parsePagination(req.query as Record<string, unknown>, 10);
  const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId : '';
  const semesterId = typeof req.query.semesterId === 'string' ? req.query.semesterId : '';
  const accountStatus = typeof req.query.accountStatus === 'string' ? req.query.accountStatus : '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${search}%`);
    where.push(
      `(u.full_name ILIKE $${params.length} OR s.register_number ILIKE $${params.length} OR u.email ILIKE $${params.length})`,
    );
  }
  if (departmentId) {
    params.push(departmentId);
    where.push(`s.department_id = $${params.length}`);
  }
  if (semesterId) {
    params.push(semesterId);
    where.push(`s.semester_id = $${params.length}`);
  }
  if (accountStatus) {
    params.push(accountStatus);
    where.push(`u.account_status = $${params.length}`);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM students s JOIN users u ON u.id = s.user_id ${whereClause}`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  params.push(limit, offset);
  const dataRes = await query(
    `SELECT s.id, s.user_id, s.register_number, s.admission_year, s.cgpa::float AS cgpa,
            s.is_elective_eligible, s.department_id, s.semester_id, s.section_id,
            u.full_name, u.email, u.phone, u.is_active, u.account_status, u.rejection_reason,
            d.code AS department_code, d.name AS department_name,
            sem.semester_number, sem.label AS semester_label,
            sec.name AS section_name
     FROM students s
     JOIN users u ON u.id = s.user_id
     JOIN departments d ON d.id = s.department_id
     JOIN semesters sem ON sem.id = s.semester_id
     JOIN sections sec ON sec.id = s.section_id
     ${whereClause}
     ORDER BY u.account_status = 'PENDING' DESC, s.register_number ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  res.json({
    success: true,
    message: 'Students fetched.',
    data: dataRes.rows,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

adminRouter.get('/students/export/csv', async (_req, res) => {
  const rows = await query(
    `SELECT s.register_number, u.full_name, u.email, d.code AS dept,
            sem.label AS semester, sec.name AS section, s.cgpa::text,
            s.is_elective_eligible, u.account_status, u.is_active
     FROM students s
     JOIN users u ON u.id = s.user_id
     JOIN departments d ON d.id = s.department_id
     JOIN semesters sem ON sem.id = s.semester_id
     JOIN sections sec ON sec.id = s.section_id
     ORDER BY d.code ASC, s.register_number ASC`,
  );

  const csv = buildCsv(
    ['Register No', 'Full Name', 'Email', 'Department', 'Semester', 'Section', 'CGPA', 'Elective Eligible', 'Status', 'Active'],
    rows.rows.map((r) => [
      r.register_number,
      r.full_name,
      r.email,
      r.dept,
      r.semester,
      r.section,
      r.cgpa,
      r.is_elective_eligible ? 'Yes' : 'No',
      r.account_status,
      r.is_active ? 'Yes' : 'No',
    ]),
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="smart-campus-students.csv"');
  res.send(csv);
});

adminRouter.post('/students', requireCsrfToken, validateBody(createStudentSchema), async (req, res, next) => {
  const body = req.body as z.infer<typeof createStudentSchema>;
  const client = await getPool().connect();
  try {
    const hash = await bcrypt.hash(body.password, 10);
    await client.query('BEGIN');
    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, phone, account_status, is_active)
       VALUES ($1, $2, $3, 'STUDENT', $4, 'APPROVED', TRUE)
       RETURNING id`,
      [body.email, hash, body.fullName, body.phone ?? null],
    );
    const stuRes = await client.query(
      `INSERT INTO students (user_id, register_number, department_id, semester_id, section_id, admission_year, cgpa, is_elective_eligible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        userRes.rows[0].id,
        body.registerNumber,
        body.departmentId,
        body.semesterId,
        body.sectionId,
        body.admissionYear,
        body.cgpa,
        body.isElectiveEligible,
      ],
    );
    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'STUDENT_CREATED',
      entityType: 'STUDENT',
      entityId: stuRes.rows[0].id,
      metadata: { registerNumber: body.registerNumber },
    });
    res.status(201).json({ success: true, message: 'Student created successfully.', data: { id: stuRes.rows[0].id } });
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = handlePgError(err, 'Failed to create student.');
    next(new AppError(mapped.status, mapped.message));
  } finally {
    client.release();
  }
});

adminRouter.patch('/students/:id', requireCsrfToken, validateBody(updateStudentSchema), async (req, res, next) => {
  const id = String(req.params.id);
  const body = req.body as z.infer<typeof updateStudentSchema>;
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ user_id: string }>(`SELECT user_id FROM students WHERE id = $1`, [id]);
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      next(new AppError(404, 'Student not found.'));
      return;
    }
    const userId = existing.rows[0].user_id;

    if (body.fullName !== undefined || body.phone !== undefined || body.isActive !== undefined) {
      await client.query(
        `UPDATE users
         SET full_name = COALESCE($1, full_name),
             phone = COALESCE($2, phone),
             is_active = COALESCE($3, is_active)
         WHERE id = $4`,
        [body.fullName ?? null, body.phone ?? null, body.isActive ?? null, userId],
      );
    }

    await client.query(
      `UPDATE students
       SET department_id = COALESCE($1, department_id),
           semester_id = COALESCE($2, semester_id),
           section_id = COALESCE($3, section_id),
           cgpa = COALESCE($4, cgpa),
           is_elective_eligible = COALESCE($5, is_elective_eligible)
       WHERE id = $6`,
      [
        body.departmentId ?? null,
        body.semesterId ?? null,
        body.sectionId ?? null,
        body.cgpa ?? null,
        body.isElectiveEligible ?? null,
        id,
      ],
    );

    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'STUDENT_UPDATED',
      entityType: 'STUDENT',
      entityId: id,
      metadata: { updatedFields: Object.keys(body) },
    });
    res.json({ success: true, message: 'Student updated successfully.', data: { id } });
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = handlePgError(err, 'Failed to update student.');
    next(new AppError(mapped.status, mapped.message));
  } finally {
    client.release();
  }
});

adminRouter.post('/students/:id/approve', requireCsrfToken, async (req, res, next) => {
  const id = String(req.params.id);
  const existing = await query<{ user_id: string; full_name: string }>(
    `SELECT s.user_id, u.full_name FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
    [id],
  );
  if (existing.rows.length === 0) {
    next(new AppError(404, 'Student not found.'));
    return;
  }
  const { user_id: userId, full_name: fullName } = existing.rows[0];
  await query(
    `UPDATE users SET account_status = 'APPROVED', rejection_reason = NULL, is_active = TRUE WHERE id = $1`,
    [userId],
  );
  await query(`UPDATE students SET is_elective_eligible = TRUE WHERE id = $1`, [id]);
  await createNotification({
    userId,
    title: 'Account Approved',
    message: `Welcome ${fullName}! Your student account has been approved. You can now sign in and explore your campus portal.`,
    type: 'SYSTEM',
    relatedUrl: '/student/dashboard',
  });
  await logAuditEvent({
    actorUserId: req.authUser!.id,
    action: 'STUDENT_APPROVED',
    entityType: 'STUDENT',
    entityId: id,
  });
  res.json({ success: true, message: 'Student approved successfully.', data: { id } });
});

adminRouter.post('/students/:id/reject', requireCsrfToken, validateBody(rejectSchema), async (req, res, next) => {
  const id = String(req.params.id);
  const { reason } = req.body as z.infer<typeof rejectSchema>;
  const existing = await query<{ user_id: string }>(`SELECT user_id FROM students WHERE id = $1`, [id]);
  if (existing.rows.length === 0) {
    next(new AppError(404, 'Student not found.'));
    return;
  }
  await query(
    `UPDATE users SET account_status = 'REJECTED', rejection_reason = $1 WHERE id = $2`,
    [reason, existing.rows[0].user_id],
  );
  await logAuditEvent({
    actorUserId: req.authUser!.id,
    action: 'STUDENT_REJECTED',
    entityType: 'STUDENT',
    entityId: id,
    metadata: { reason },
  });
  res.json({ success: true, message: 'Student registration rejected.', data: { id } });
});

// -----------------------------------------------------------------------------
// FACULTY CRUD + Availability
// -----------------------------------------------------------------------------
adminRouter.get('/faculty', async (req, res) => {
  const { page, limit, offset, search } = parsePagination(req.query as Record<string, unknown>, 10);
  const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId : '';
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${search}%`);
    where.push(
      `(u.full_name ILIKE $${params.length} OR f.employee_code ILIKE $${params.length} OR u.email ILIKE $${params.length})`,
    );
  }
  if (departmentId) {
    params.push(departmentId);
    where.push(`f.department_id = $${params.length}`);
  }
  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM faculty f JOIN users u ON u.id = f.user_id ${whereClause}`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  params.push(limit, offset);
  const dataRes = await query(
    `SELECT f.id, f.user_id, f.employee_code, f.department_id, f.designation, f.specialization,
            f.max_weekly_hours, u.full_name, u.email, u.phone, u.is_active, u.account_status,
            d.code AS department_code, d.name AS department_name,
            COALESCE((SELECT SUM(sub.weekly_hours) FROM subjects sub WHERE sub.assigned_faculty_id = f.id), 0)::int AS assigned_hours,
            COALESCE((SELECT COUNT(*) FROM subjects sub WHERE sub.assigned_faculty_id = f.id), 0)::int AS assigned_subjects
     FROM faculty f
     JOIN users u ON u.id = f.user_id
     JOIN departments d ON d.id = f.department_id
     ${whereClause}
     ORDER BY f.employee_code ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  res.json({
    success: true,
    message: 'Faculty fetched.',
    data: dataRes.rows,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

adminRouter.post('/faculty', requireCsrfToken, validateBody(createFacultySchema), async (req, res, next) => {
  const body = req.body as z.infer<typeof createFacultySchema>;
  const client = await getPool().connect();
  try {
    const hash = await bcrypt.hash(body.password, 10);
    await client.query('BEGIN');
    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, phone, account_status, is_active)
       VALUES ($1, $2, $3, 'FACULTY', $4, 'APPROVED', TRUE)
       RETURNING id`,
      [body.email, hash, body.fullName, body.phone ?? null],
    );
    const facRes = await client.query(
      `INSERT INTO faculty (user_id, employee_code, department_id, designation, specialization, max_weekly_hours)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        userRes.rows[0].id,
        body.employeeCode,
        body.departmentId,
        body.designation,
        body.specialization ?? null,
        body.maxWeeklyHours,
      ],
    );
    // Default faculty availability to available for all class slots.
    await client.query(
      `INSERT INTO faculty_availability (faculty_id, time_slot_id, is_available)
       SELECT $1, id, TRUE FROM time_slots WHERE slot_type = 'CLASS'
       ON CONFLICT (faculty_id, time_slot_id) DO NOTHING`,
      [facRes.rows[0].id],
    );
    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'FACULTY_CREATED',
      entityType: 'FACULTY',
      entityId: facRes.rows[0].id,
      metadata: { employeeCode: body.employeeCode },
    });
    res.status(201).json({ success: true, message: 'Faculty account created.', data: { id: facRes.rows[0].id } });
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = handlePgError(err, 'Failed to create faculty account.');
    next(new AppError(mapped.status, mapped.message));
  } finally {
    client.release();
  }
});

adminRouter.patch('/faculty/:id', requireCsrfToken, validateBody(updateFacultySchema), async (req, res, next) => {
  const id = String(req.params.id);
  const body = req.body as z.infer<typeof updateFacultySchema>;
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ user_id: string }>(`SELECT user_id FROM faculty WHERE id = $1`, [id]);
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      next(new AppError(404, 'Faculty member not found.'));
      return;
    }
    if (body.fullName !== undefined || body.phone !== undefined || body.isActive !== undefined) {
      await client.query(
        `UPDATE users
         SET full_name = COALESCE($1, full_name),
             phone = COALESCE($2, phone),
             is_active = COALESCE($3, is_active)
         WHERE id = $4`,
        [body.fullName ?? null, body.phone ?? null, body.isActive ?? null, existing.rows[0].user_id],
      );
    }
    await client.query(
      `UPDATE faculty
       SET department_id = COALESCE($1, department_id),
           designation = COALESCE($2, designation),
           specialization = COALESCE($3, specialization),
           max_weekly_hours = COALESCE($4, max_weekly_hours)
       WHERE id = $5`,
      [
        body.departmentId ?? null,
        body.designation ?? null,
        body.specialization ?? null,
        body.maxWeeklyHours ?? null,
        id,
      ],
    );
    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'FACULTY_UPDATED',
      entityType: 'FACULTY',
      entityId: id,
    });
    res.json({ success: true, message: 'Faculty member updated.', data: { id } });
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = handlePgError(err, 'Failed to update faculty member.');
    next(new AppError(mapped.status, mapped.message));
  } finally {
    client.release();
  }
});

adminRouter.get('/faculty/:id/availability', async (req, res) => {
  const rows = await query(
    `SELECT ts.id AS time_slot_id, ts.day_of_week, ts.period_number, ts.label,
            TO_CHAR(ts.start_time, 'HH24:MI') AS start_time,
            TO_CHAR(ts.end_time, 'HH24:MI') AS end_time,
            COALESCE(fa.is_available, TRUE) AS is_available,
            fa.notes
     FROM time_slots ts
     LEFT JOIN faculty_availability fa ON fa.time_slot_id = ts.id AND fa.faculty_id = $1
     WHERE ts.slot_type = 'CLASS'
     ORDER BY ts.day_of_week ASC, ts.slot_order ASC`,
    [String(req.params.id)],
  );
  res.json({ success: true, message: 'Faculty availability fetched.', data: rows.rows });
});

adminRouter.put(
  '/faculty/:id/availability',
  requireCsrfToken,
  validateBody(availabilityUpdateSchema),
  async (req, res) => {
    const facultyId = String(req.params.id);
    const { items } = req.body as z.infer<typeof availabilityUpdateSchema>;
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      for (const item of items) {
        await client.query(
          `INSERT INTO faculty_availability (faculty_id, time_slot_id, is_available, notes)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (faculty_id, time_slot_id)
           DO UPDATE SET is_available = EXCLUDED.is_available, notes = EXCLUDED.notes`,
          [facultyId, item.timeSlotId, item.isAvailable, item.notes ?? null],
        );
      }
      await client.query('COMMIT');
      await logAuditEvent({
        actorUserId: req.authUser!.id,
        action: 'FACULTY_AVAILABILITY_UPDATED',
        entityType: 'FACULTY',
        entityId: facultyId,
      });
      res.json({ success: true, message: 'Faculty availability updated.', data: { facultyId } });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
);

// -----------------------------------------------------------------------------
// DEPARTMENTS CRUD
// -----------------------------------------------------------------------------
adminRouter.get('/departments', async (_req, res) => {
  const rows = await query(
    `SELECT d.id, d.code, d.name, d.description, d.hod_user_id, u.full_name AS hod_name,
            (SELECT COUNT(*)::int FROM students s WHERE s.department_id = d.id) AS student_count,
            (SELECT COUNT(*)::int FROM faculty f WHERE f.department_id = d.id) AS faculty_count,
            (SELECT COUNT(*)::int FROM subjects sub WHERE sub.department_id = d.id) AS subject_count
     FROM departments d
     LEFT JOIN users u ON u.id = d.hod_user_id
     ORDER BY d.code ASC`,
  );
  res.json({ success: true, message: 'Departments fetched.', data: rows.rows });
});

adminRouter.post('/departments', requireCsrfToken, validateBody(departmentSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof departmentSchema>;
  try {
    const r = await query(
      `INSERT INTO departments (code, name, description, hod_user_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [b.code, b.name, b.description ?? null, b.hodUserId ?? null],
    );
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'DEPARTMENT_CREATED',
      entityType: 'DEPARTMENT',
      entityId: r.rows[0].id,
      metadata: { code: b.code },
    });
    res.status(201).json({ success: true, message: 'Department created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create department.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.patch('/departments/:id', requireCsrfToken, validateBody(departmentSchema.partial()), async (req, res, next) => {
  const b = req.body as Partial<z.infer<typeof departmentSchema>>;
  try {
    const r = await query(
      `UPDATE departments
       SET code = COALESCE($1, code),
           name = COALESCE($2, name),
           description = COALESCE($3, description),
           hod_user_id = COALESCE($4, hod_user_id)
       WHERE id = $5 RETURNING *`,
      [b.code ?? null, b.name ?? null, b.description ?? null, b.hodUserId ?? null, String(req.params.id)],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Department not found.'));
      return;
    }
    res.json({ success: true, message: 'Department updated.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to update department.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.delete('/departments/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const r = await query(`DELETE FROM departments WHERE id = $1 RETURNING id`, [String(req.params.id)]);
    if (r.rows.length === 0) {
      next(new AppError(404, 'Department not found.'));
      return;
    }
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'DEPARTMENT_DELETED',
      entityType: 'DEPARTMENT',
      entityId: String(req.params.id),
    });
    res.json({ success: true, message: 'Department removed.', data: null });
  } catch (err) {
    const mapped = handlePgError(err, 'Cannot remove department.');
    next(new AppError(mapped.status, mapped.message));
  }
});

// -----------------------------------------------------------------------------
// SUBJECTS CRUD
// -----------------------------------------------------------------------------
adminRouter.get('/subjects', async (req, res) => {
  const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId : '';
  const params: unknown[] = [];
  let where = '';
  if (departmentId) {
    params.push(departmentId);
    where = 'WHERE s.department_id = $1';
  }
  const rows = await query(
    `SELECT s.id, s.code, s.name, s.department_id, s.semester_id, s.subject_type,
            s.credits::float AS credits, s.weekly_hours, s.requires_consecutive_periods,
            s.consecutive_length, s.assigned_faculty_id,
            d.code AS department_code, sem.label AS semester_label,
            u.full_name AS faculty_name, f.employee_code
     FROM subjects s
     JOIN departments d ON d.id = s.department_id
     JOIN semesters sem ON sem.id = s.semester_id
     LEFT JOIN faculty f ON f.id = s.assigned_faculty_id
     LEFT JOIN users u ON u.id = f.user_id
     ${where}
     ORDER BY d.code ASC, s.code ASC`,
    params,
  );
  res.json({ success: true, message: 'Subjects fetched.', data: rows.rows });
});

adminRouter.post('/subjects', requireCsrfToken, validateBody(subjectSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof subjectSchema>;
  try {
    const r = await query(
      `INSERT INTO subjects (code, name, department_id, semester_id, subject_type, credits, weekly_hours, requires_consecutive_periods, consecutive_length, assigned_faculty_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        b.code,
        b.name,
        b.departmentId,
        b.semesterId,
        b.subjectType,
        b.credits,
        b.weeklyHours,
        b.requiresConsecutivePeriods || b.subjectType === 'LAB',
        b.subjectType === 'LAB' ? Math.max(2, b.consecutiveLength) : b.consecutiveLength,
        b.assignedFacultyId ?? null,
      ],
    );
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'SUBJECT_CREATED',
      entityType: 'SUBJECT',
      entityId: r.rows[0].id,
      metadata: { code: b.code },
    });
    res.status(201).json({ success: true, message: 'Subject created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create subject.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.patch('/subjects/:id', requireCsrfToken, validateBody(subjectSchema.partial()), async (req, res, next) => {
  const b = req.body as Partial<z.infer<typeof subjectSchema>>;
  try {
    const r = await query(
      `UPDATE subjects
       SET code = COALESCE($1, code),
           name = COALESCE($2, name),
           department_id = COALESCE($3, department_id),
           semester_id = COALESCE($4, semester_id),
           subject_type = COALESCE($5, subject_type),
           credits = COALESCE($6, credits),
           weekly_hours = COALESCE($7, weekly_hours),
           requires_consecutive_periods = COALESCE($8, requires_consecutive_periods),
           consecutive_length = COALESCE($9, consecutive_length),
           assigned_faculty_id = $10
       WHERE id = $11 RETURNING *`,
      [
        b.code ?? null,
        b.name ?? null,
        b.departmentId ?? null,
        b.semesterId ?? null,
        b.subjectType ?? null,
        b.credits ?? null,
        b.weeklyHours ?? null,
        b.requiresConsecutivePeriods ?? null,
        b.consecutiveLength ?? null,
        b.assignedFacultyId === undefined ? null : b.assignedFacultyId,
        String(req.params.id),
      ],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Subject not found.'));
      return;
    }
    res.json({ success: true, message: 'Subject updated.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to update subject.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.delete('/subjects/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const r = await query(`DELETE FROM subjects WHERE id = $1 RETURNING id`, [String(req.params.id)]);
    if (r.rows.length === 0) {
      next(new AppError(404, 'Subject not found.'));
      return;
    }
    res.json({ success: true, message: 'Subject deleted.', data: null });
  } catch (err) {
    const mapped = handlePgError(err, 'Cannot delete subject because it is referenced in schedules or electives.');
    next(new AppError(mapped.status, mapped.message));
  }
});

// -----------------------------------------------------------------------------
// CLASSROOMS CRUD
// -----------------------------------------------------------------------------
adminRouter.get('/classrooms', async (_req, res) => {
  const rows = await query(
    `SELECT c.id, c.room_code, c.building, c.floor_number, c.room_type, c.capacity,
            c.has_projector, c.is_active, c.department_id, d.code AS department_code
     FROM classrooms c
     LEFT JOIN departments d ON d.id = c.department_id
     ORDER BY c.room_code ASC`,
  );
  res.json({ success: true, message: 'Classrooms fetched.', data: rows.rows });
});

adminRouter.post('/classrooms', requireCsrfToken, validateBody(classroomSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof classroomSchema>;
  try {
    const r = await query(
      `INSERT INTO classrooms (room_code, building, floor_number, room_type, capacity, has_projector, is_active, department_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [b.roomCode, b.building, b.floorNumber, b.roomType, b.capacity, b.hasProjector, b.isActive, b.departmentId ?? null],
    );
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'CLASSROOM_CREATED',
      entityType: 'CLASSROOM',
      entityId: r.rows[0].id,
      metadata: { roomCode: b.roomCode },
    });
    res.status(201).json({ success: true, message: 'Classroom created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create classroom.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.patch('/classrooms/:id', requireCsrfToken, validateBody(classroomSchema.partial()), async (req, res, next) => {
  const b = req.body as Partial<z.infer<typeof classroomSchema>>;
  try {
    const r = await query(
      `UPDATE classrooms
       SET room_code = COALESCE($1, room_code),
           building = COALESCE($2, building),
           floor_number = COALESCE($3, floor_number),
           room_type = COALESCE($4, room_type),
           capacity = COALESCE($5, capacity),
           has_projector = COALESCE($6, has_projector),
           is_active = COALESCE($7, is_active),
           department_id = COALESCE($8, department_id)
       WHERE id = $9 RETURNING *`,
      [
        b.roomCode ?? null,
        b.building ?? null,
        b.floorNumber ?? null,
        b.roomType ?? null,
        b.capacity ?? null,
        b.hasProjector ?? null,
        b.isActive ?? null,
        b.departmentId ?? null,
        String(req.params.id),
      ],
    );
    if (r.rows.length === 0) {
      next(new AppError(404, 'Classroom not found.'));
      return;
    }
    res.json({ success: true, message: 'Classroom updated.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to update classroom.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.delete('/classrooms/:id', requireCsrfToken, async (req, res, next) => {
  try {
    const r = await query(`DELETE FROM classrooms WHERE id = $1 RETURNING id`, [String(req.params.id)]);
    if (r.rows.length === 0) {
      next(new AppError(404, 'Classroom not found.'));
      return;
    }
    res.json({ success: true, message: 'Classroom deleted.', data: null });
  } catch (err) {
    const mapped = handlePgError(err, 'Cannot delete classroom referenced by a timetable.');
    next(new AppError(mapped.status, mapped.message));
  }
});

// -----------------------------------------------------------------------------
// ACADEMIC CONFIG: Semesters, Sections, Settings, Audit Logs
// -----------------------------------------------------------------------------
adminRouter.get('/academic', async (_req, res) => {
  const [departments, semesters, sections, settings, timeSlots] = await Promise.all([
    query(`SELECT id, code, name FROM departments ORDER BY code ASC`),
    query(`SELECT id, academic_year, semester_number, label, start_date, end_date, is_current FROM semesters ORDER BY academic_year DESC, semester_number ASC`),
    query(
      `SELECT sec.id, sec.department_id, sec.semester_id, sec.name, sec.capacity,
              d.code AS department_code, sem.label AS semester_label
       FROM sections sec
       JOIN departments d ON d.id = sec.department_id
       JOIN semesters sem ON sem.id = sec.semester_id
       ORDER BY d.code ASC, sem.semester_number ASC, sec.name ASC`,
    ),
    query(`SELECT id, setting_key, setting_value, description, updated_at FROM campus_settings ORDER BY setting_key ASC`),
    query(
      `SELECT id, day_of_week, slot_order, period_number, slot_type, label,
              TO_CHAR(start_time, 'HH24:MI') AS start_time,
              TO_CHAR(end_time, 'HH24:MI') AS end_time
       FROM time_slots ORDER BY day_of_week ASC, slot_order ASC`,
    ),
  ]);

  res.json({
    success: true,
    message: 'Academic configuration loaded.',
    data: {
      departments: departments.rows,
      semesters: semesters.rows,
      sections: sections.rows,
      settings: settings.rows,
      timeSlots: timeSlots.rows,
    },
  });
});

adminRouter.post('/semesters', requireCsrfToken, validateBody(semesterSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof semesterSchema>;
  try {
    const r = await query(
      `INSERT INTO semesters (academic_year, semester_number, label, start_date, end_date, is_current)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [b.academicYear, b.semesterNumber, b.label, b.startDate, b.endDate, b.isCurrent],
    );
    res.status(201).json({ success: true, message: 'Semester created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create semester.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.post('/sections', requireCsrfToken, validateBody(sectionSchema), async (req, res, next) => {
  const b = req.body as z.infer<typeof sectionSchema>;
  try {
    const r = await query(
      `INSERT INTO sections (department_id, semester_id, name, capacity)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [b.departmentId, b.semesterId, b.name, b.capacity],
    );
    res.status(201).json({ success: true, message: 'Section created.', data: r.rows[0] });
  } catch (err) {
    const mapped = handlePgError(err, 'Failed to create section.');
    next(new AppError(mapped.status, mapped.message));
  }
});

adminRouter.put('/settings/:key', requireCsrfToken, validateBody(settingUpdateSchema), async (req, res) => {
  const key = String(req.params.key);
  const { settingValue, description } = req.body as z.infer<typeof settingUpdateSchema>;
  const r = await query(
    `INSERT INTO campus_settings (setting_key, setting_value, description, updated_by)
     VALUES ($1, $2::jsonb, $3, $4)
     ON CONFLICT (setting_key)
     DO UPDATE SET setting_value = EXCLUDED.setting_value,
                   description = COALESCE(EXCLUDED.description, campus_settings.description),
                   updated_by = EXCLUDED.updated_by
     RETURNING *`,
    [key, JSON.stringify(settingValue), description ?? null, req.authUser!.id],
  );
  await logAuditEvent({
    actorUserId: req.authUser!.id,
    action: 'SETTING_UPDATED',
    entityType: 'SETTING',
    entityId: key,
  });
  res.json({ success: true, message: 'Setting saved.', data: r.rows[0] });
});

adminRouter.get('/audit-logs', async (_req, res) => {
  const rows = await query(
    `SELECT al.id, al.action, al.entity_type, al.entity_id, al.metadata, al.created_at,
            u.full_name AS actor_name, u.role AS actor_role
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_user_id
     ORDER BY al.created_at DESC
     LIMIT 50`,
  );
  res.json({ success: true, message: 'Audit logs fetched.', data: rows.rows });
});

export default adminRouter;
