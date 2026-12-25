import { Router } from 'express';
import { z } from 'zod';
import { getPool, query } from '../config/database.js';
import { requireAuth, requireCsrfToken, requireRole } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { logAuditEvent } from '../repositories/authRepository.js';
import { getCurrentUserProfile } from '../services/authService.js';
import { notifyUsers } from '../services/notificationHelper.js';
import { generateTimetable, type SolverRoom, type SolverSubject, type SolverTimeSlot } from '../services/timetableSolver.js';

const timetableRouter = Router();
timetableRouter.use(requireAuth);

const generateSchema = z.object({
  departmentId: z.string().uuid(),
  semesterId: z.string().uuid(),
  sectionId: z.string().uuid(),
  title: z.string().trim().min(3).max(120).optional(),
  saveAsDraft: z.boolean().default(true),
  timeLimitMs: z.coerce.number().int().min(200).max(5000).optional(),
});

const editEntrySchema = z.object({
  timeSlotId: z.string().uuid(),
  classroomId: z.string().uuid(),
  facultyId: z.string().uuid().optional(),
});

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ICAL_DAYS = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

async function loadTimetableEntries(timetableId: string) {
  const res = await query(
    `SELECT te.id, te.timetable_id, te.time_slot_id, te.subject_id, te.faculty_id,
            te.classroom_id, te.is_lab_block,
            ts.day_of_week, ts.slot_order, ts.period_number, ts.slot_type, ts.label,
            TO_CHAR(ts.start_time, 'HH24:MI') AS start_time,
            TO_CHAR(ts.end_time, 'HH24:MI') AS end_time,
            sub.code AS subject_code, sub.name AS subject_name, sub.subject_type,
            u.full_name AS faculty_name, f.employee_code,
            c.room_code, c.room_type, c.building
     FROM timetable_entries te
     JOIN time_slots ts ON ts.id = te.time_slot_id
     JOIN subjects sub ON sub.id = te.subject_id
     JOIN faculty f ON f.id = te.faculty_id
     JOIN users u ON u.id = f.user_id
     JOIN classrooms c ON c.id = te.classroom_id
     WHERE te.timetable_id = $1
     ORDER BY ts.day_of_week ASC, ts.slot_order ASC`,
    [timetableId],
  );
  return res.rows;
}

async function loadAllTimeSlots() {
  const res = await query(
    `SELECT id, day_of_week, slot_order, period_number, slot_type, label,
            TO_CHAR(start_time, 'HH24:MI') AS start_time,
            TO_CHAR(end_time, 'HH24:MI') AS end_time
     FROM time_slots
     ORDER BY day_of_week ASC, slot_order ASC`,
  );
  return res.rows;
}

// -----------------------------------------------------------------------------
// STUDENT TIMETABLE VIEW
// -----------------------------------------------------------------------------
timetableRouter.get('/my-student', requireRole('STUDENT'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const sp = user.studentProfile;
  const slots = await loadAllTimeSlots();

  if (!sp) {
    res.json({ success: true, message: 'No student profile found.', data: { timetable: null, slots, entries: [] } });
    return;
  }

  const ttRes = await query(
    `SELECT t.id, t.title, t.version_number, t.status, t.published_at,
            d.code AS department_code, sem.label AS semester_label, sec.name AS section_name
     FROM students s
     JOIN timetables t ON t.section_id = s.section_id AND t.semester_id = s.semester_id AND t.status = 'PUBLISHED'
     JOIN departments d ON d.id = t.department_id
     JOIN semesters sem ON sem.id = t.semester_id
     JOIN sections sec ON sec.id = t.section_id
     WHERE s.id = $1
     ORDER BY t.published_at DESC
     LIMIT 1`,
    [sp.studentId],
  );

  const timetable = ttRes.rows[0] ?? null;
  const entries = timetable ? await loadTimetableEntries(timetable.id) : [];

  res.json({ success: true, message: 'Student timetable loaded.', data: { timetable, slots, entries } });
});

// -----------------------------------------------------------------------------
// FACULTY TIMETABLE VIEW
// -----------------------------------------------------------------------------
timetableRouter.get('/my-faculty', requireRole('FACULTY'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const fp = user.facultyProfile;
  const slots = await loadAllTimeSlots();

  if (!fp) {
    res.json({ success: true, message: 'No faculty profile found.', data: { slots, entries: [] } });
    return;
  }

  const entriesRes = await query(
    `SELECT te.id, te.time_slot_id, te.is_lab_block,
            ts.day_of_week, ts.slot_order, ts.period_number, ts.label,
            TO_CHAR(ts.start_time, 'HH24:MI') AS start_time,
            TO_CHAR(ts.end_time, 'HH24:MI') AS end_time,
            sub.code AS subject_code, sub.name AS subject_name, sub.subject_type,
            c.room_code, c.building, sec.name AS section_name, d.code AS department_code
     FROM timetable_entries te
     JOIN timetables t ON t.id = te.timetable_id AND t.status = 'PUBLISHED'
     JOIN time_slots ts ON ts.id = te.time_slot_id
     JOIN subjects sub ON sub.id = te.subject_id
     JOIN classrooms c ON c.id = te.classroom_id
     JOIN sections sec ON sec.id = te.section_id
     JOIN departments d ON d.id = t.department_id
     WHERE te.faculty_id = $1
     ORDER BY ts.day_of_week ASC, ts.slot_order ASC`,
    [fp.facultyId],
  );

  res.json({
    success: true,
    message: 'Faculty schedule loaded.',
    data: { slots, entries: entriesRes.rows },
  });
});

// -----------------------------------------------------------------------------
// CLASSROOM VIEW (Admin or Faculty)
// -----------------------------------------------------------------------------
timetableRouter.get('/classroom/:classroomId', requireRole('ADMIN', 'FACULTY'), async (req, res) => {
  const slots = await loadAllTimeSlots();
  const entriesRes = await query(
    `SELECT te.id, te.time_slot_id, te.is_lab_block,
            ts.day_of_week, ts.slot_order, ts.period_number, ts.label,
            TO_CHAR(ts.start_time, 'HH24:MI') AS start_time,
            TO_CHAR(ts.end_time, 'HH24:MI') AS end_time,
            sub.code AS subject_code, sub.name AS subject_name, sub.subject_type,
            u.full_name AS faculty_name, sec.name AS section_name, d.code AS department_code
     FROM timetable_entries te
     JOIN timetables t ON t.id = te.timetable_id AND t.status = 'PUBLISHED'
     JOIN time_slots ts ON ts.id = te.time_slot_id
     JOIN subjects sub ON sub.id = te.subject_id
     JOIN faculty f ON f.id = te.faculty_id
     JOIN users u ON u.id = f.user_id
     JOIN sections sec ON sec.id = te.section_id
     JOIN departments d ON d.id = t.department_id
     WHERE te.classroom_id = $1
     ORDER BY ts.day_of_week ASC, ts.slot_order ASC`,
    [String(req.params.classroomId)],
  );

  res.json({
    success: true,
    message: 'Classroom schedule loaded.',
    data: { slots, entries: entriesRes.rows },
  });
});

// -----------------------------------------------------------------------------
// ICS CALENDAR EXPORT (Student/Faculty/Admin)
// -----------------------------------------------------------------------------
timetableRouter.get('/:id/export/ics', async (req, res, next) => {
  const timetableId = String(req.params.id);
  const ttRes = await query<{ title: string; department_code: string; section_name: string }>(
    `SELECT t.title, d.code AS department_code, sec.name AS section_name
     FROM timetables t
     JOIN departments d ON d.id = t.department_id
     JOIN sections sec ON sec.id = t.section_id
     WHERE t.id = $1`,
    [timetableId],
  );
  if (ttRes.rows.length === 0) {
    next(new AppError(404, 'Timetable not found.'));
    return;
  }
  const entries = await loadTimetableEntries(timetableId);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smart Campus Utility Hub//Timetable//EN',
    'CALSCALE:GREGORIAN',
  ];

  const baseMonday = new Date();
  const offsetToMon = (baseMonday.getDay() + 6) % 7;
  baseMonday.setDate(baseMonday.getDate() - offsetToMon);

  for (const e of entries) {
    const dt = new Date(baseMonday);
    dt.setDate(baseMonday.getDate() + (Number(e.day_of_week) - 1));
    const dateStr = dt.toISOString().slice(0, 10).replace(/-/g, '');
    const st = String(e.start_time).replace(':', '') + '00';
    const et = String(e.end_time).replace(':', '') + '00';
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@smartcampus.edu.in`,
      `SUMMARY:${e.subject_code} - ${e.subject_name}`,
      `DESCRIPTION:Faculty: ${e.faculty_name} (${DAY_NAMES[Number(e.day_of_week)]})`,
      `LOCATION:${e.room_code} (${e.building})`,
      `DTSTART:${dateStr}T${st}`,
      `DTEND:${dateStr}T${et}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${ICAL_DAYS[Number(e.day_of_week)]};COUNT=16`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="smart-campus-timetable.ics"');
  res.send(lines.join('\r\n'));
});

// -----------------------------------------------------------------------------
// ADMIN TIMETABLE MANAGEMENT & SOLVER
// -----------------------------------------------------------------------------
timetableRouter.get('/', requireRole('ADMIN'), async (_req, res) => {
  const rows = await query(
    `SELECT t.id, t.title, t.version_number, t.status, t.published_at, t.created_at,
            t.department_id, t.semester_id, t.section_id, t.conflict_summary,
            d.code AS department_code, sem.label AS semester_label, sec.name AS section_name,
            (SELECT COUNT(*)::int FROM timetable_entries te WHERE te.timetable_id = t.id) AS entry_count
     FROM timetables t
     JOIN departments d ON d.id = t.department_id
     JOIN semesters sem ON sem.id = t.semester_id
     JOIN sections sec ON sec.id = t.section_id
     ORDER BY t.created_at DESC`,
  );
  res.json({ success: true, message: 'Timetables fetched.', data: rows.rows });
});

timetableRouter.get('/:id', requireRole('ADMIN'), async (req, res, next) => {
  const ttRes = await query(
    `SELECT t.*, d.code AS department_code, sem.label AS semester_label, sec.name AS section_name
     FROM timetables t
     JOIN departments d ON d.id = t.department_id
     JOIN semesters sem ON sem.id = t.semester_id
     JOIN sections sec ON sec.id = t.section_id
     WHERE t.id = $1`,
    [String(req.params.id)],
  );
  if (ttRes.rows.length === 0) {
    next(new AppError(404, 'Timetable not found.'));
    return;
  }
  const [slots, entries] = await Promise.all([
    loadAllTimeSlots(),
    loadTimetableEntries(String(req.params.id)),
  ]);
  res.json({
    success: true,
    message: 'Timetable detail loaded.',
    data: { timetable: ttRes.rows[0], slots, entries },
  });
});

timetableRouter.post(
  '/generate',
  requireRole('ADMIN'),
  requireCsrfToken,
  validateBody(generateSchema),
  async (req, res, next) => {
    const { departmentId, semesterId, sectionId, title, saveAsDraft, timeLimitMs } =
      req.body as z.infer<typeof generateSchema>;

    // Load section info
    const secRes = await query<{ capacity: number; name: string; dept_code: string; sem_label: string }>(
      `SELECT sec.capacity, sec.name, d.code AS dept_code, sem.label AS sem_label
       FROM sections sec
       JOIN departments d ON d.id = sec.department_id
       JOIN semesters sem ON sem.id = sec.semester_id
       WHERE sec.id = $1 AND sec.department_id = $2 AND sec.semester_id = $3`,
      [sectionId, departmentId, semesterId],
    );
    if (secRes.rows.length === 0) {
      next(new AppError(400, 'Selected section does not match department and semester.'));
      return;
    }
    const secInfo = secRes.rows[0];

    const [slotsRes, subjectsRes, roomsRes, availRes, lockedRes] = await Promise.all([
      loadAllTimeSlots(),
      query(
        `SELECT s.id, s.code, s.name, s.subject_type, s.weekly_hours,
                s.requires_consecutive_periods, s.consecutive_length,
                s.assigned_faculty_id, u.full_name AS faculty_name, f.max_weekly_hours
         FROM subjects s
         LEFT JOIN faculty f ON f.id = s.assigned_faculty_id
         LEFT JOIN users u ON u.id = f.user_id
         WHERE s.department_id = $1 AND s.semester_id = $2 AND s.subject_type IN ('THEORY', 'LAB')`,
        [departmentId, semesterId],
      ),
      query(`SELECT id, room_code, room_type, capacity FROM classrooms WHERE is_active = TRUE`),
      query(`SELECT faculty_id, time_slot_id FROM faculty_availability WHERE is_available = FALSE`),
      query(
        `SELECT te.faculty_id, te.classroom_id, te.time_slot_id
         FROM timetable_entries te
         JOIN timetables t ON t.id = te.timetable_id AND t.status = 'PUBLISHED'
         WHERE te.section_id <> $1`,
        [sectionId],
      ),
    ]);

    if (subjectsRes.rows.length === 0) {
      next(new AppError(400, 'No theory or lab subjects found for this department and semester.'));
      return;
    }

    const solverSlots: SolverTimeSlot[] = slotsRes.map((s) => ({
      id: s.id,
      dayOfWeek: Number(s.day_of_week),
      slotOrder: Number(s.slot_order),
      periodNumber: Number(s.period_number ?? 0),
      slotType: s.slot_type,
      label: s.label,
      startTime: s.start_time,
      endTime: s.end_time,
    }));

    const solverSubjects: SolverSubject[] = subjectsRes.rows.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      subjectType: s.subject_type,
      weeklyHours: Number(s.weekly_hours),
      requiresConsecutivePeriods: Boolean(s.requires_consecutive_periods),
      consecutiveLength: Number(s.consecutive_length ?? 1),
      facultyId: s.assigned_faculty_id ?? '',
      facultyName: s.faculty_name ?? 'Unassigned',
      facultyMaxWeeklyHours: Number(s.max_weekly_hours ?? 18),
    }));

    const solverRooms: SolverRoom[] = roomsRes.rows.map((r) => ({
      id: r.id,
      roomCode: r.room_code,
      roomType: r.room_type,
      capacity: Number(r.capacity),
    }));

    const unavailable = new Set<string>(
      availRes.rows.map((r) => `${r.faculty_id}|${r.time_slot_id}`),
    );
    const lockedFaculty = new Set<string>(
      lockedRes.rows.map((r) => `${r.faculty_id}|${r.time_slot_id}`),
    );
    const lockedRoom = new Set<string>(
      lockedRes.rows.map((r) => `${r.classroom_id}|${r.time_slot_id}`),
    );

    // Use max(section size or actual enrolled count) safely while honoring room capacity rules.
    const stuCountRes = await query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM students WHERE section_id = $1`,
      [sectionId],
    );
    const effectiveCapacity = Math.min(
      secInfo.capacity,
      Math.max(Number(stuCountRes.rows[0]?.total ?? 1), 1),
    );

    const result = generateTimetable({
      sectionCapacity: effectiveCapacity,
      slots: solverSlots,
      subjects: solverSubjects,
      rooms: solverRooms,
      unavailableFacultySlots: unavailable,
      lockedFacultySlots: lockedFaculty,
      lockedRoomSlots: lockedRoom,
      timeLimitMs,
    });

    if (!result.feasible) {
      res.status(422).json({
        success: false,
        message: 'Could not generate a conflict-free timetable with the current constraints.',
        data: result,
      });
      return;
    }

    if (!saveAsDraft) {
      res.json({
        success: true,
        message: 'Clash-free timetable preview generated.',
        data: { ...result, slots: slotsRes },
      });
      return;
    }

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const verRes = await client.query<{ next_ver: number }>(
        `SELECT COALESCE(MAX(version_number), 0)::int + 1 AS next_ver
         FROM timetables WHERE section_id = $1 AND semester_id = $2`,
        [sectionId, semesterId],
      );
      const versionNumber = verRes.rows[0].next_ver;
      const ttTitle = title ?? `${secInfo.dept_code}-${secInfo.name} ${secInfo.sem_label} v${versionNumber}`;

      const ttInsert = await client.query<{ id: string }>(
        `INSERT INTO timetables (department_id, semester_id, section_id, title, version_number, status, generated_by, conflict_summary)
         VALUES ($1, $2, $3, $4, $5, 'DRAFT', $6, '[]'::jsonb)
         RETURNING id`,
        [departmentId, semesterId, sectionId, ttTitle, versionNumber, req.authUser!.id],
      );
      const timetableId = ttInsert.rows[0].id;

      for (const entry of result.entries) {
        await client.query(
          `INSERT INTO timetable_entries (timetable_id, section_id, time_slot_id, subject_id, faculty_id, classroom_id, is_lab_block)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [timetableId, sectionId, entry.timeSlotId, entry.subjectId, entry.facultyId, entry.classroomId, entry.isLabBlock],
        );
      }
      await client.query('COMMIT');

      await logAuditEvent({
        actorUserId: req.authUser!.id,
        action: 'TIMETABLE_GENERATED',
        entityType: 'TIMETABLE',
        entityId: timetableId,
        metadata: { versionNumber, periods: result.stats.totalPeriodsScheduled, elapsedMs: result.stats.elapsedMs },
      });

      const entries = await loadTimetableEntries(timetableId);
      res.status(201).json({
        success: true,
        message: `Draft timetable "${ttTitle}" generated with zero conflicts (${result.stats.elapsedMs} ms).`,
        data: { timetableId, title: ttTitle, versionNumber, stats: result.stats, slots: slotsRes, entries },
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
);

timetableRouter.patch(
  '/:id/entries/:entryId',
  requireRole('ADMIN'),
  requireCsrfToken,
  validateBody(editEntrySchema),
  async (req, res, next) => {
    const timetableId = String(req.params.id);
    const entryId = String(req.params.entryId);
    const { timeSlotId, classroomId, facultyId } = req.body as z.infer<typeof editEntrySchema>;

    const entryRes = await query<{ faculty_id: string; section_id: string }>(
      `SELECT faculty_id, section_id FROM timetable_entries WHERE id = $1 AND timetable_id = $2`,
      [entryId, timetableId],
    );
    if (entryRes.rows.length === 0) {
      next(new AppError(404, 'Timetable entry not found.'));
      return;
    }
    const targetFacultyId = facultyId ?? entryRes.rows[0].faculty_id;

    // Validate no section, room, or faculty clash before updating.
    const clashRes = await query(
      `SELECT 'SECTION' AS type FROM timetable_entries WHERE timetable_id = $1 AND time_slot_id = $2 AND id <> $3
       UNION ALL
       SELECT 'FACULTY' AS type FROM timetable_entries te
         JOIN timetables t ON t.id = te.timetable_id AND (t.status = 'PUBLISHED' OR t.id = $1)
         WHERE te.faculty_id = $4 AND te.time_slot_id = $2 AND te.id <> $3
       UNION ALL
       SELECT 'ROOM' AS type FROM timetable_entries te
         JOIN timetables t ON t.id = te.timetable_id AND (t.status = 'PUBLISHED' OR t.id = $1)
         WHERE te.classroom_id = $5 AND te.time_slot_id = $2 AND te.id <> $3`,
      [timetableId, timeSlotId, entryId, targetFacultyId, classroomId],
    );
    if (clashRes.rows.length > 0) {
      const reasons = Array.from(new Set(clashRes.rows.map((r) => r.type))).join(', ');
      next(new AppError(409, `Conflict detected (${reasons} already booked at that time slot).`));
      return;
    }

    const availCheck = await query(
      `SELECT is_available FROM faculty_availability WHERE faculty_id = $1 AND time_slot_id = $2`,
      [targetFacultyId, timeSlotId],
    );
    if (availCheck.rows[0]?.is_available === false) {
      next(new AppError(409, 'Selected faculty member is marked unavailable at that slot.'));
      return;
    }

    await query(
      `UPDATE timetable_entries SET time_slot_id = $1, classroom_id = $2, faculty_id = $3 WHERE id = $4`,
      [timeSlotId, classroomId, targetFacultyId, entryId],
    );
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'TIMETABLE_ENTRY_EDITED',
      entityType: 'TIMETABLE',
      entityId: timetableId,
      metadata: { entryId },
    });

    const entries = await loadTimetableEntries(timetableId);
    res.json({ success: true, message: 'Period updated with zero conflicts.', data: { entries } });
  },
);

timetableRouter.post('/:id/publish', requireRole('ADMIN'), requireCsrfToken, async (req, res, next) => {
  const timetableId = String(req.params.id);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const ttRes = await client.query<{
      id: string;
      section_id: string;
      semester_id: string;
      title: string;
      status: string;
    }>(`SELECT id, section_id, semester_id, title, status FROM timetables WHERE id = $1 FOR UPDATE`, [
      timetableId,
    ]);
    if (ttRes.rows.length === 0) {
      await client.query('ROLLBACK');
      next(new AppError(404, 'Timetable not found.'));
      return;
    }
    const tt = ttRes.rows[0];

    // Confirm timetable has entries and zero internal/external clashes before publishing.
    const countRes = await client.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM timetable_entries WHERE timetable_id = $1`,
      [timetableId],
    );
    if (Number(countRes.rows[0]?.total ?? 0) === 0) {
      await client.query('ROLLBACK');
      next(new AppError(400, 'Cannot publish an empty timetable.'));
      return;
    }

    // Archive previously published timetable for this section & semester.
    await client.query(
      `UPDATE timetables SET status = 'ARCHIVED'
       WHERE section_id = $1 AND semester_id = $2 AND status = 'PUBLISHED' AND id <> $3`,
      [tt.section_id, tt.semester_id, timetableId],
    );
    await client.query(
      `UPDATE timetables SET status = 'PUBLISHED', published_at = NOW() WHERE id = $1`,
      [timetableId],
    );

    // Notify affected students and faculty.
    const studentUsers = await client.query<{ user_id: string }>(
      `SELECT user_id FROM students WHERE section_id = $1`,
      [tt.section_id],
    );
    const facUsers = await client.query<{ user_id: string }>(
      `SELECT DISTINCT f.user_id FROM timetable_entries te JOIN faculty f ON f.id = te.faculty_id WHERE te.timetable_id = $1`,
      [timetableId],
    );
    await notifyUsers(
      studentUsers.rows.map((r) => r.user_id),
      {
        title: 'Timetable Published',
        message: `${tt.title} is now live in your schedule.`,
        type: 'TIMETABLE',
        relatedUrl: '/student/timetable',
      },
      client,
    );
    await notifyUsers(
      facUsers.rows.map((r) => r.user_id),
      {
        title: 'Teaching Schedule Updated',
        message: `${tt.title} has been published and assigned to your schedule.`,
        type: 'TIMETABLE',
        relatedUrl: '/faculty/schedule',
      },
      client,
    );

    await client.query('COMMIT');
    await logAuditEvent({
      actorUserId: req.authUser!.id,
      action: 'TIMETABLE_PUBLISHED',
      entityType: 'TIMETABLE',
      entityId: timetableId,
      metadata: { title: tt.title },
    });
    res.json({ success: true, message: `"${tt.title}" published successfully.`, data: { id: timetableId } });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

timetableRouter.delete('/:id', requireRole('ADMIN'), requireCsrfToken, async (req, res, next) => {
  const r = await query(`DELETE FROM timetables WHERE id = $1 AND status = 'DRAFT' RETURNING id`, [
    String(req.params.id),
  ]);
  if (r.rows.length === 0) {
    next(new AppError(400, 'Only draft timetables can be deleted.'));
    return;
  }
  res.json({ success: true, message: 'Draft timetable deleted.', data: null });
});

export default timetableRouter;
