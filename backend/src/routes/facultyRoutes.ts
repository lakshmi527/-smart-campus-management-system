import { Router } from 'express';
import { query } from '../config/database.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { getCurrentUserProfile } from '../services/authService.js';

const facultyRouter = Router();

facultyRouter.use(requireAuth, requireRole('FACULTY'));

facultyRouter.get('/subjects', async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const facultyId = user.facultyProfile?.facultyId;
  if (!facultyId) {
    res.json({ success: true, message: 'No faculty profile.', data: [] });
    return;
  }
  const rows = await query(
    `SELECT s.id, s.code, s.name, s.subject_type, s.credits::float AS credits, s.weekly_hours,
            d.code AS department_code, sem.label AS semester_label,
            (SELECT COUNT(*)::int FROM students st WHERE st.department_id = s.department_id AND st.semester_id = s.semester_id) AS student_count
     FROM subjects s
     JOIN departments d ON d.id = s.department_id
     JOIN semesters sem ON sem.id = s.semester_id
     WHERE s.assigned_faculty_id = $1
     ORDER BY s.code ASC`,
    [facultyId],
  );
  res.json({ success: true, message: 'Assigned subjects fetched.', data: rows.rows });
});

facultyRouter.get('/students', async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const facultyId = user.facultyProfile?.facultyId;
  if (!facultyId) {
    res.json({ success: true, message: 'No faculty profile.', data: [] });
    return;
  }
  const rows = await query(
    `SELECT DISTINCT s.id, s.register_number, u.full_name, u.email,
            d.code AS department_code, sem.label AS semester_label, sec.name AS section_name,
            s.cgpa::float AS cgpa
     FROM students s
     JOIN users u ON u.id = s.user_id
     JOIN departments d ON d.id = s.department_id
     JOIN semesters sem ON sem.id = s.semester_id
     JOIN sections sec ON sec.id = s.section_id
     JOIN subjects sub ON sub.department_id = s.department_id AND sub.semester_id = s.semester_id
     WHERE sub.assigned_faculty_id = $1
     ORDER BY d.code ASC, s.register_number ASC`,
    [facultyId],
  );
  res.json({ success: true, message: 'Assigned students fetched.', data: rows.rows });
});

facultyRouter.get('/elective-students', async (req, res) => {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const facultyId = user.facultyProfile?.facultyId;
  if (!facultyId) {
    res.json({ success: true, message: 'No faculty profile.', data: [] });
    return;
  }
  const rows = await query(
    `SELECT e.id AS elective_id, e.code AS elective_code, e.title AS elective_title,
            e.seat_capacity, e.registration_status,
            s.register_number, u.full_name AS student_name, d.code AS department_code,
            ea.cgpa_snapshot::float AS cgpa, ea.allocation_status, ea.allocated_rank
     FROM electives e
     LEFT JOIN elective_allocations ea ON ea.elective_id = e.id AND ea.allocation_status <> 'CANCELLED'
     LEFT JOIN students s ON s.id = ea.student_id
     LEFT JOIN users u ON u.id = s.user_id
     LEFT JOIN departments d ON d.id = s.department_id
     WHERE e.faculty_id = $1
     ORDER BY e.code ASC, ea.cgpa_snapshot DESC NULLS LAST`,
    [facultyId],
  );
  res.json({ success: true, message: 'Elective enrollments fetched.', data: rows.rows });
});

export default facultyRouter;
