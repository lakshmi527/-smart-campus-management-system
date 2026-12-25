import { getPool, query } from '../config/database.js';
import type {
  AuthUserRow,
  FacultyProfileInfo,
  RegistrationOptions,
  StudentProfileInfo,
} from '../types/auth.js';

export async function findUserByEmail(email: string): Promise<AuthUserRow | null> {
  const res = await query<AuthUserRow>(
    `SELECT id, email, password_hash, full_name, role, phone, is_active,
            token_version, account_status, last_login_at, password_changed_at
     FROM users
     WHERE email = $1`,
    [email.toLowerCase()],
  );
  return res.rows[0] ?? null;
}

export async function findUserById(userId: string): Promise<AuthUserRow | null> {
  const res = await query<AuthUserRow>(
    `SELECT id, email, password_hash, full_name, role, phone, is_active,
            token_version, account_status, last_login_at, password_changed_at
     FROM users
     WHERE id = $1`,
    [userId],
  );
  return res.rows[0] ?? null;
}

export async function findStudentProfileByUserId(
  userId: string,
): Promise<StudentProfileInfo | undefined> {
  const res = await query<{
    student_id: string;
    register_number: string;
    department_code: string;
    department_name: string;
    semester_number: number;
    semester_label: string;
    section_name: string;
    admission_year: number;
    cgpa: string;
    is_elective_eligible: boolean;
  }>(
    `SELECT
       s.id AS student_id,
       s.register_number,
       d.code AS department_code,
       d.name AS department_name,
       sem.semester_number,
       sem.label AS semester_label,
       sec.name AS section_name,
       s.admission_year,
       s.cgpa::text AS cgpa,
       s.is_elective_eligible
     FROM students s
     JOIN departments d ON d.id = s.department_id
     JOIN semesters sem ON sem.id = s.semester_id
     JOIN sections sec ON sec.id = s.section_id
     WHERE s.user_id = $1`,
    [userId],
  );

  const row = res.rows[0];
  if (!row) return undefined;

  return {
    studentId: row.student_id,
    registerNumber: row.register_number,
    departmentCode: row.department_code,
    departmentName: row.department_name,
    semesterNumber: row.semester_number,
    semesterLabel: row.semester_label,
    sectionName: row.section_name,
    admissionYear: row.admission_year,
    cgpa: Number(row.cgpa),
    isElectiveEligible: row.is_elective_eligible,
  };
}

export async function findFacultyProfileByUserId(
  userId: string,
): Promise<FacultyProfileInfo | undefined> {
  const res = await query<{
    faculty_id: string;
    employee_code: string;
    department_code: string;
    department_name: string;
    designation: string;
    specialization: string | null;
    max_weekly_hours: number;
  }>(
    `SELECT
       f.id AS faculty_id,
       f.employee_code,
       d.code AS department_code,
       d.name AS department_name,
       f.designation,
       f.specialization,
       f.max_weekly_hours
     FROM faculty f
     JOIN departments d ON d.id = f.department_id
     WHERE f.user_id = $1`,
    [userId],
  );

  const row = res.rows[0];
  if (!row) return undefined;

  return {
    facultyId: row.faculty_id,
    employeeCode: row.employee_code,
    departmentCode: row.department_code,
    departmentName: row.department_name,
    designation: row.designation,
    specialization: row.specialization,
    maxWeeklyHours: row.max_weekly_hours,
  };
}

export async function updateLastLogin(userId: string): Promise<void> {
  await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [userId]);
}

export async function updatePasswordAndBumpTokenVersion(
  userId: string,
  newPasswordHash: string,
): Promise<void> {
  await query(
    `UPDATE users
     SET password_hash = $1,
         token_version = token_version + 1,
         password_changed_at = NOW()
     WHERE id = $2`,
    [newPasswordHash, userId],
  );
}

export async function getRegistrationOptions(): Promise<RegistrationOptions> {
  const [deptsRes, semsRes, secsRes] = await Promise.all([
    query<{ id: string; code: string; name: string }>(
      `SELECT id, code, name FROM departments ORDER BY code ASC`,
    ),
    query<{
      id: string;
      academic_year: string;
      semester_number: number;
      label: string;
      is_current: boolean;
    }>(
      `SELECT id, academic_year, semester_number, label, is_current
       FROM semesters
       ORDER BY academic_year DESC, semester_number ASC`,
    ),
    query<{ id: string; department_id: string; semester_id: string; name: string }>(
      `SELECT id, department_id, semester_id, name
       FROM sections
       ORDER BY name ASC`,
    ),
  ]);

  return {
    departments: deptsRes.rows,
    semesters: semsRes.rows.map((s) => ({
      id: s.id,
      academicYear: s.academic_year,
      semesterNumber: s.semester_number,
      label: s.label,
      isCurrent: s.is_current,
    })),
    sections: secsRes.rows.map((sec) => ({
      id: sec.id,
      departmentId: sec.department_id,
      semesterId: sec.semester_id,
      name: sec.name,
    })),
  };
}

export async function createPendingStudentAccount(params: {
  fullName: string;
  registerNumber: string;
  email: string;
  passwordHash: string;
  departmentId: string;
  semesterId: string;
  sectionId: string;
  admissionYear: number;
}): Promise<{ userId: string; email: string; registerNumber: string }> {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    // Confirm section matches selected department and semester to prevent tampered IDs.
    const validSection = await client.query<{ id: string }>(
      `SELECT id FROM sections WHERE id = $1 AND department_id = $2 AND semester_id = $3`,
      [params.sectionId, params.departmentId, params.semesterId],
    );
    if (validSection.rows.length === 0) {
      throw Object.assign(new Error('INVALID_SECTION_COMBINATION'), { code: 'INVALID_SECTION' });
    }

    const userRes = await client.query<{ id: string; email: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, account_status, is_active)
       VALUES ($1, $2, $3, 'STUDENT', 'PENDING', TRUE)
       RETURNING id, email`,
      [params.email.toLowerCase(), params.passwordHash, params.fullName],
    );
    const userId = userRes.rows[0].id;

    // CGPA starts at 0.00 and eligibility starts FALSE until Admin verifies & approves.
    await client.query(
      `INSERT INTO students (
         user_id, register_number, department_id, semester_id, section_id,
         admission_year, cgpa, is_elective_eligible
       )
       VALUES ($1, $2, $3, $4, $5, $6, 0.00, FALSE)`,
      [
        userId,
        params.registerNumber.toUpperCase(),
        params.departmentId,
        params.semesterId,
        params.sectionId,
        params.admissionYear,
      ],
    );

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'STUDENT_SELF_REGISTERED', 'USER', $2, $3::jsonb)`,
      [
        userId,
        userId,
        JSON.stringify({
          registerNumber: params.registerNumber.toUpperCase(),
          accountStatus: 'PENDING',
        }),
      ],
    );

    // Notify active administrators about the pending verification request.
    await client.query(
      `INSERT INTO notifications (user_id, title, message, notification_type, related_url)
       SELECT u.id,
              'New Student Registration Pending',
              $1,
              'SYSTEM',
              '/admin/dashboard'
       FROM users u
       WHERE u.role = 'ADMIN' AND u.is_active = TRUE`,
      [`${params.fullName} (${params.registerNumber.toUpperCase()}) is awaiting account approval.`],
    );

    await client.query('COMMIT');
    return {
      userId,
      email: userRes.rows[0].email,
      registerNumber: params.registerNumber.toUpperCase(),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function logAuditEvent(params: {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        params.actorUserId,
        params.action,
        params.entityType,
        params.entityId ?? null,
        JSON.stringify(params.metadata ?? {}),
      ],
    );
  } catch (err) {
    console.error('[Audit Log Warning]', err instanceof Error ? err.message : err);
  }
}

export async function getAdminOverviewSummary(): Promise<{
  totalStudents: number;
  totalFaculty: number;
  pendingApprovals: number;
}> {
  const res = await query<{
    total_students: string;
    total_faculty: string;
    pending_approvals: string;
  }>(`
    SELECT
      (SELECT COUNT(*)::text FROM students) AS total_students,
      (SELECT COUNT(*)::text FROM faculty) AS total_faculty,
      (SELECT COUNT(*)::text FROM users WHERE account_status = 'PENDING') AS pending_approvals
  `);

  const row = res.rows[0];
  return {
    totalStudents: Number(row?.total_students ?? 0),
    totalFaculty: Number(row?.total_faculty ?? 0),
    pendingApprovals: Number(row?.pending_approvals ?? 0),
  };
}
