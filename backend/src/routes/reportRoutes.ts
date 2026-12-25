import { Router } from 'express';
import { query } from '../config/database.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { buildCsv } from '../utils/helpers.js';

const reportRouter = Router();
reportRouter.use(requireAuth, requireRole('ADMIN'));

reportRouter.get('/overview', async (_req, res) => {
  const [deptStudents, facultyWorkload, classroomUtil, electiveDemand, eventStats, clubStats, pendingRes] =
    await Promise.all([
      query(
        `SELECT d.code, d.name,
                COUNT(DISTINCT s.id)::int AS student_count,
                COUNT(DISTINCT f.id)::int AS faculty_count,
                ROUND(COALESCE(AVG(s.cgpa), 0)::numeric, 2)::float AS avg_cgpa
         FROM departments d
         LEFT JOIN students s ON s.department_id = d.id
         LEFT JOIN faculty f ON f.department_id = d.id
         GROUP BY d.id, d.code, d.name
         ORDER BY d.code ASC`,
      ),
      query(
        `SELECT u.full_name, f.employee_code, d.code AS department_code, f.max_weekly_hours,
                COALESCE(SUM(sub.weekly_hours), 0)::int AS assigned_hours
         FROM faculty f
         JOIN users u ON u.id = f.user_id
         JOIN departments d ON d.id = f.department_id
         LEFT JOIN subjects sub ON sub.assigned_faculty_id = f.id
         GROUP BY f.id, u.full_name, f.employee_code, d.code, f.max_weekly_hours
         ORDER BY assigned_hours DESC`,
      ),
      query(
        `SELECT c.room_code, c.room_type, c.capacity,
                COUNT(te.id)::int AS used_periods
         FROM classrooms c
         LEFT JOIN timetable_entries te ON te.classroom_id = c.id
           AND EXISTS (SELECT 1 FROM timetables t WHERE t.id = te.timetable_id AND t.status = 'PUBLISHED')
         GROUP BY c.id, c.room_code, c.room_type, c.capacity
         ORDER BY c.room_code ASC`,
      ),
      query(
        `SELECT e.code, e.title, e.seat_capacity,
                COALESCE((SELECT COUNT(*) FROM elective_allocations ea WHERE ea.elective_id = e.id AND ea.allocation_status <> 'CANCELLED'), 0)::int AS filled_seats,
                COALESCE((SELECT COUNT(*) FROM elective_preferences ep WHERE ep.elective_id = e.id AND ep.preference_rank = 1), 0)::int AS first_choice_demand,
                COALESCE((SELECT COUNT(*) FROM waitlists w WHERE w.elective_id = e.id AND w.status = 'WAITING'), 0)::int AS waitlist_count
         FROM electives e
         ORDER BY e.code ASC`,
      ),
      query(
        `SELECT e.title, e.category, e.max_participants, e.status,
                COALESCE((SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.status IN ('REGISTERED', 'ATTENDED')), 0)::int AS registered_count
         FROM events e
         ORDER BY e.start_at DESC`,
      ),
      query(
        `SELECT c.name, c.category,
                COALESCE((SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'APPROVED'), 0)::int AS members,
                COALESCE((SELECT COUNT(*) FROM club_memberships cm WHERE cm.club_id = c.id AND cm.status = 'PENDING'), 0)::int AS pending
         FROM clubs c
         ORDER BY c.name ASC`,
      ),
      query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM users WHERE account_status = 'PENDING'`,
      ),
    ]);

  res.json({
    success: true,
    message: 'Analytics report generated.',
    data: {
      departmentSummary: deptStudents.rows,
      facultyWorkload: facultyWorkload.rows,
      classroomUtilization: classroomUtil.rows,
      electiveDemand: electiveDemand.rows,
      eventParticipation: eventStats.rows,
      clubMembership: clubStats.rows,
      pendingApprovals: Number(pendingRes.rows[0]?.total ?? 0),
    },
  });
});

reportRouter.get('/export/departments', async (_req, res) => {
  const rows = await query(
    `SELECT d.code, d.name, COUNT(DISTINCT s.id)::int AS students, COUNT(DISTINCT f.id)::int AS faculty,
            ROUND(COALESCE(AVG(s.cgpa), 0)::numeric, 2)::text AS avg_cgpa
     FROM departments d
     LEFT JOIN students s ON s.department_id = d.id
     LEFT JOIN faculty f ON f.department_id = d.id
     GROUP BY d.id, d.code, d.name ORDER BY d.code ASC`,
  );
  const csv = buildCsv(
    ['Code', 'Department', 'Students', 'Faculty', 'Avg CGPA'],
    rows.rows.map((r) => [r.code, r.name, r.students, r.faculty, r.avg_cgpa]),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="department-analytics.csv"');
  res.send(csv);
});

export default reportRouter;
