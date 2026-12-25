import { Router } from 'express';
import { query } from '../config/database.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { getCurrentUserProfile } from '../services/authService.js';

const dashboardRouter = Router();

function getJsDayToCampusDay(date = new Date()): number {
  const d = date.getDay(); // 0=Sun..6=Sat
  return d === 0 ? 1 : d; // Default Sunday view to Monday schedule preview
}

/**
 * GET /api/dashboards/student
 */
dashboardRouter.get('/student', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const studentId = user.studentProfile?.studentId;
  const todayDow = getJsDayToCampusDay();

  if (!studentId) {
    res.json({ success: true, message: 'Student dashboard loaded.', data: { user } });
    return;
  }

  const [
    todayClassesRes,
    weeklyCountRes,
    electivesRes,
    allocationRes,
    waitlistRes,
    upcomingEventsRes,
    myRegsRes,
    clubsRes,
    notifRes,
    unreadRes,
  ] = await Promise.all([
    query(
      `SELECT te.id, ts.day_of_week, ts.period_number, ts.label,
              TO_CHAR(ts.start_time, 'HH24:MI') AS start_time,
              TO_CHAR(ts.end_time, 'HH24:MI') AS end_time,
              sub.code AS subject_code, sub.name AS subject_name, sub.subject_type,
              u.full_name AS faculty_name, c.room_code, c.room_type
       FROM students s
       JOIN timetables t ON t.section_id = s.section_id AND t.semester_id = s.semester_id AND t.status = 'PUBLISHED'
       JOIN timetable_entries te ON te.timetable_id = t.id
       JOIN time_slots ts ON ts.id = te.time_slot_id
       JOIN subjects sub ON sub.id = te.subject_id
       JOIN faculty f ON f.id = te.faculty_id
       JOIN users u ON u.id = f.user_id
       JOIN classrooms c ON c.id = te.classroom_id
       WHERE s.id = $1 AND ts.day_of_week = $2
       ORDER BY ts.slot_order ASC`,
      [studentId, todayDow],
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM students s
       JOIN timetables t ON t.section_id = s.section_id AND t.semester_id = s.semester_id AND t.status = 'PUBLISHED'
       JOIN timetable_entries te ON te.timetable_id = t.id
       WHERE s.id = $1`,
      [studentId],
    ),
    query(
      `SELECT e.id, e.code, e.title, e.seat_capacity, e.min_cgpa::float AS min_cgpa,
              e.preference_deadline, e.registration_status,
              u.full_name AS faculty_name,
              COALESCE((SELECT COUNT(*) FROM elective_allocations ea WHERE ea.elective_id = e.id AND ea.allocation_status <> 'CANCELLED'), 0)::int AS filled_seats
       FROM electives e
       LEFT JOIN faculty f ON f.id = e.faculty_id
       LEFT JOIN users u ON u.id = f.user_id
       ORDER BY e.code ASC
       LIMIT 6`,
    ),
    query(
      `SELECT ea.id, ea.allocation_status, ea.allocated_rank, ea.cgpa_snapshot::float AS cgpa_snapshot,
              ea.allocated_at, e.code AS elective_code, e.title AS elective_title,
              u.full_name AS faculty_name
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
      `SELECT w.id, w.waitlist_position, w.status, e.code AS elective_code, e.title AS elective_title
       FROM waitlists w
       JOIN electives e ON e.id = w.elective_id
       WHERE w.student_id = $1 AND w.status = 'WAITING'
       ORDER BY w.waitlist_position ASC`,
      [studentId],
    ),
    query(
      `SELECT e.id, e.title, e.category, e.venue, e.start_at, e.end_at, e.registration_deadline,
              e.max_participants, e.organizer_name,
              COALESCE((SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.status = 'REGISTERED'), 0)::int AS registered_count,
              EXISTS(SELECT 1 FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = $1 AND er.status = 'REGISTERED') AS is_registered
       FROM events e
       WHERE e.status = 'UPCOMING'
       ORDER BY e.start_at ASC
       LIMIT 4`,
      [req.authUser!.id],
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM event_registrations
       WHERE user_id = $1 AND status = 'REGISTERED'`,
      [req.authUser!.id],
    ),
    query(
      `SELECT c.id, c.name, c.category, cm.member_role, cm.status
       FROM club_memberships cm
       JOIN clubs c ON c.id = cm.club_id
       WHERE cm.user_id = $1 AND cm.status <> 'REJECTED'
       ORDER BY cm.joined_at DESC`,
      [req.authUser!.id],
    ),
    query(
      `SELECT id, title, message, notification_type, related_url, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 5`,
      [req.authUser!.id],
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [req.authUser!.id],
    ),
  ]);

  res.json({
    success: true,
    message: 'Student dashboard loaded.',
    data: {
      user,
      stats: {
        cgpa: user.studentProfile?.cgpa ?? 0,
        todayClassCount: todayClassesRes.rows.length,
        weeklyClassCount: Number(weeklyCountRes.rows[0]?.total ?? 0),
        registeredEventsCount: Number(myRegsRes.rows[0]?.total ?? 0),
        clubCount: clubsRes.rows.filter((c) => c.status === 'APPROVED').length,
        unreadNotifications: Number(unreadRes.rows[0]?.total ?? 0),
      },
      todayClasses: todayClassesRes.rows,
      availableElectives: electivesRes.rows,
      allocation: allocationRes.rows[0] ?? null,
      waitlists: waitlistRes.rows,
      upcomingEvents: upcomingEventsRes.rows,
      clubs: clubsRes.rows,
      recentNotifications: notifRes.rows,
    },
  });
});

/**
 * GET /api/dashboards/faculty
 */
dashboardRouter.get('/faculty', requireAuth, requireRole('FACULTY'), async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const facultyId = user.facultyProfile?.facultyId;
  const todayDow = getJsDayToCampusDay();

  if (!facultyId) {
    res.json({ success: true, message: 'Faculty dashboard loaded.', data: { user } });
    return;
  }

  const [
    subjectsRes,
    todayClassesRes,
    workloadRes,
    studentCountRes,
    electivesRes,
    eventsRes,
    notifRes,
    unreadRes,
  ] = await Promise.all([
    query(
      `SELECT s.id, s.code, s.name, s.subject_type, s.credits::float AS credits, s.weekly_hours,
              d.code AS department_code, sem.label AS semester_label
       FROM subjects s
       JOIN departments d ON d.id = s.department_id
       JOIN semesters sem ON sem.id = s.semester_id
       WHERE s.assigned_faculty_id = $1
       ORDER BY s.code ASC`,
      [facultyId],
    ),
    query(
      `SELECT te.id, ts.day_of_week, ts.period_number, ts.label,
              TO_CHAR(ts.start_time, 'HH24:MI') AS start_time,
              TO_CHAR(ts.end_time, 'HH24:MI') AS end_time,
              sub.code AS subject_code, sub.name AS subject_name, sub.subject_type,
              c.room_code, sec.name AS section_name, d.code AS department_code
       FROM timetable_entries te
       JOIN timetables t ON t.id = te.timetable_id AND t.status = 'PUBLISHED'
       JOIN time_slots ts ON ts.id = te.time_slot_id
       JOIN subjects sub ON sub.id = te.subject_id
       JOIN classrooms c ON c.id = te.classroom_id
       JOIN sections sec ON sec.id = te.section_id
       JOIN departments d ON d.id = t.department_id
       WHERE te.faculty_id = $1 AND ts.day_of_week = $2
       ORDER BY ts.slot_order ASC`,
      [facultyId, todayDow],
    ),
    query(
      `SELECT ts.day_of_week, COUNT(te.id)::int AS periods
       FROM (SELECT generate_series(1, 6) AS day_of_week) d
       LEFT JOIN time_slots ts ON ts.day_of_week = d.day_of_week
       LEFT JOIN timetable_entries te ON te.time_slot_id = ts.id AND te.faculty_id = $1
         AND EXISTS (SELECT 1 FROM timetables t WHERE t.id = te.timetable_id AND t.status = 'PUBLISHED')
       GROUP BY ts.day_of_week
       ORDER BY ts.day_of_week NULLS LAST`,
      [facultyId],
    ),
    query<{ total: string }>(
      `SELECT COUNT(DISTINCT s.id)::text AS total
       FROM students s
       JOIN subjects sub ON sub.department_id = s.department_id AND sub.semester_id = s.semester_id
       WHERE sub.assigned_faculty_id = $1`,
      [facultyId],
    ),
    query(
      `SELECT e.id, e.code, e.title, e.seat_capacity, e.registration_status,
              COALESCE((SELECT COUNT(*) FROM elective_allocations ea WHERE ea.elective_id = e.id AND ea.allocation_status <> 'CANCELLED'), 0)::int AS enrolled_count,
              COALESCE((SELECT COUNT(*) FROM elective_preferences ep WHERE ep.elective_id = e.id), 0)::int AS preference_count
       FROM electives e
       WHERE e.faculty_id = $1
       ORDER BY e.code ASC`,
      [facultyId],
    ),
    query(
      `SELECT id, title, category, venue, start_at, max_participants, status
       FROM events
       WHERE status = 'UPCOMING'
       ORDER BY start_at ASC
       LIMIT 4`,
    ),
    query(
      `SELECT id, title, message, notification_type, related_url, is_read, created_at
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [req.authUser!.id],
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [req.authUser!.id],
    ),
  ]);

  const dayNames = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const workloadByDay = [1, 2, 3, 4, 5, 6].map((dow) => {
    const found = workloadRes.rows.find((r) => Number(r.day_of_week) === dow);
    return { day: dayNames[dow], periods: found ? Number(found.periods) : 0 };
  });

  const assignedHours = subjectsRes.rows.reduce((sum, s) => sum + Number(s.weekly_hours ?? 0), 0);

  res.json({
    success: true,
    message: 'Faculty dashboard loaded.',
    data: {
      user,
      stats: {
        assignedSubjects: subjectsRes.rows.length,
        totalStudents: Number(studentCountRes.rows[0]?.total ?? 0),
        todayClasses: todayClassesRes.rows.length,
        weeklyHours: assignedHours,
        maxWeeklyHours: user.facultyProfile?.maxWeeklyHours ?? 18,
        unreadNotifications: Number(unreadRes.rows[0]?.total ?? 0),
      },
      subjects: subjectsRes.rows,
      todayClasses: todayClassesRes.rows,
      workloadByDay,
      electives: electivesRes.rows,
      upcomingEvents: eventsRes.rows,
      recentNotifications: notifRes.rows,
    },
  });
});

/**
 * GET /api/dashboards/admin
 */
dashboardRouter.get('/admin', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const [
    user,
    countsRes,
    deptChartRes,
    electiveChartRes,
    eventChartRes,
    classroomUtilRes,
    timetableStatusRes,
    recentRegsRes,
    recentLogsRes,
    unreadRes,
  ] = await Promise.all([
    getCurrentUserProfile(req.authUser!.id),
    query<{
      students: string;
      faculty: string;
      departments: string;
      subjects: string;
      classrooms: string;
      electives: string;
      events: string;
      pending_approvals: string;
      clubs: string;
    }>(`
      SELECT
        (SELECT COUNT(*)::text FROM students) AS students,
        (SELECT COUNT(*)::text FROM faculty) AS faculty,
        (SELECT COUNT(*)::text FROM departments) AS departments,
        (SELECT COUNT(*)::text FROM subjects) AS subjects,
        (SELECT COUNT(*)::text FROM classrooms) AS classrooms,
        (SELECT COUNT(*)::text FROM electives) AS electives,
        (SELECT COUNT(*)::text FROM events) AS events,
        (SELECT COUNT(*)::text FROM users WHERE account_status = 'PENDING') AS pending_approvals,
        (SELECT COUNT(*)::text FROM clubs) AS clubs
    `),
    query(
      `SELECT d.code AS department, d.name,
              COUNT(DISTINCT s.id)::int AS students,
              COUNT(DISTINCT f.id)::int AS faculty
       FROM departments d
       LEFT JOIN students s ON s.department_id = d.id
       LEFT JOIN faculty f ON f.department_id = d.id
       GROUP BY d.id, d.code, d.name
       ORDER BY d.code ASC`,
    ),
    query(
      `SELECT e.code, e.title, e.seat_capacity::int AS capacity,
              COALESCE((SELECT COUNT(*) FROM elective_allocations ea WHERE ea.elective_id = e.id AND ea.allocation_status <> 'CANCELLED'), 0)::int AS allocated,
              COALESCE((SELECT COUNT(*) FROM elective_preferences ep WHERE ep.elective_id = e.id AND ep.preference_rank = 1), 0)::int AS first_choice_demand
       FROM electives e
       ORDER BY e.code ASC`,
    ),
    query(
      `SELECT e.title, e.category, e.max_participants::int AS capacity,
              COALESCE((SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.status = 'REGISTERED'), 0)::int AS registrations
       FROM events e
       ORDER BY e.start_at DESC
       LIMIT 5`,
    ),
    query(
      `SELECT c.room_code, c.room_type, c.capacity,
              COUNT(te.id)::int AS scheduled_periods
       FROM classrooms c
       LEFT JOIN timetable_entries te ON te.classroom_id = c.id
         AND EXISTS (SELECT 1 FROM timetables t WHERE t.id = te.timetable_id AND t.status = 'PUBLISHED')
       GROUP BY c.id, c.room_code, c.room_type, c.capacity
       ORDER BY c.room_code ASC`,
    ),
    query(
      `SELECT status, COUNT(*)::int AS count FROM timetables GROUP BY status`,
    ),
    query(
      `SELECT u.id, u.full_name, u.email, u.account_status, u.created_at,
              s.register_number, d.code AS department_code
       FROM users u
       JOIN students s ON s.user_id = u.id
       JOIN departments d ON d.id = s.department_id
       ORDER BY u.created_at DESC
       LIMIT 5`,
    ),
    query(
      `SELECT al.id, al.action, al.entity_type, al.created_at, u.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC
       LIMIT 8`,
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [req.authUser!.id],
    ),
  ]);

  const c = countsRes.rows[0];
  res.json({
    success: true,
    message: 'Admin dashboard loaded.',
    data: {
      user,
      stats: {
        totalStudents: Number(c?.students ?? 0),
        totalFaculty: Number(c?.faculty ?? 0),
        totalDepartments: Number(c?.departments ?? 0),
        totalSubjects: Number(c?.subjects ?? 0),
        totalClassrooms: Number(c?.classrooms ?? 0),
        totalElectives: Number(c?.electives ?? 0),
        totalEvents: Number(c?.events ?? 0),
        totalClubs: Number(c?.clubs ?? 0),
        pendingApprovals: Number(c?.pending_approvals ?? 0),
        unreadNotifications: Number(unreadRes.rows[0]?.total ?? 0),
      },
      departmentDistribution: deptChartRes.rows,
      electiveUtilization: electiveChartRes.rows,
      eventParticipation: eventChartRes.rows,
      classroomUtilization: classroomUtilRes.rows,
      timetableStatus: timetableStatusRes.rows,
      recentRegistrations: recentRegsRes.rows,
      recentActivities: recentLogsRes.rows,
    },
  });
});

export default dashboardRouter;
