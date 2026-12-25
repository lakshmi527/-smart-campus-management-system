import bcrypt from 'bcrypt';
import {
  createStandalonePool,
  getSafeDatabaseErrorMessage,
  isDatabaseConfigured,
} from '../config/database.js';
import { env } from '../config/env.js';

/**
 * Idempotent development seed script.
 * Safe to run multiple times without creating duplicate records.
 * Refuses to run when NODE_ENV=production.
 */

interface DepartmentSeed {
  code: string;
  name: string;
  description: string;
}

interface FacultySeed {
  email: string;
  fullName: string;
  phone: string;
  employeeCode: string;
  deptCode: string;
  designation: string;
  specialization: string;
  maxWeeklyHours: number;
}

interface StudentSeed {
  email: string;
  fullName: string;
  phone: string;
  registerNumber: string;
  deptCode: string;
  cgpa: number;
}

const DEPARTMENTS: DepartmentSeed[] = [
  {
    code: 'CSBS',
    name: 'Computer Science and Business Systems',
    description: 'Interdisciplinary program blending core computer science with business strategy.',
  },
  {
    code: 'CSE',
    name: 'Computer Science and Engineering',
    description: 'Core engineering program focused on algorithms, systems, and software design.',
  },
  {
    code: 'IT',
    name: 'Information Technology',
    description:
      'Applied computing program covering networks, cloud platforms, and enterprise apps.',
  },
];

const FACULTY_DATA: FacultySeed[] = [
  {
    email: 'aravind.nair@smartcampus.edu.in',
    fullName: 'Dr. Aravind Nair',
    phone: '9840100101',
    employeeCode: 'FAC-CSBS-001',
    deptCode: 'CSBS',
    designation: 'Professor & HOD',
    specialization: 'Business Analytics & Data Mining',
    maxWeeklyHours: 16,
  },
  {
    email: 'kavitha.subramanian@smartcampus.edu.in',
    fullName: 'Prof. Kavitha Subramanian',
    phone: '9840100102',
    employeeCode: 'FAC-CSBS-002',
    deptCode: 'CSBS',
    designation: 'Associate Professor',
    specialization: 'Artificial Intelligence & Machine Learning',
    maxWeeklyHours: 18,
  },
  {
    email: 'raghavendra.rao@smartcampus.edu.in',
    fullName: 'Prof. Raghavendra Rao',
    phone: '9840100103',
    employeeCode: 'FAC-CSBS-003',
    deptCode: 'CSBS',
    designation: 'Assistant Professor',
    specialization: 'Database Systems & Enterprise Architecture',
    maxWeeklyHours: 18,
  },
  {
    email: 'deepika.menon@smartcampus.edu.in',
    fullName: 'Dr. Deepika Menon',
    phone: '9840100104',
    employeeCode: 'FAC-CSE-001',
    deptCode: 'CSE',
    designation: 'Professor & HOD',
    specialization: 'Algorithms & Distributed Systems',
    maxWeeklyHours: 16,
  },
  {
    email: 'suresh.krishnan@smartcampus.edu.in',
    fullName: 'Prof. Suresh Krishnan',
    phone: '9840100105',
    employeeCode: 'FAC-CSE-002',
    deptCode: 'CSE',
    designation: 'Associate Professor',
    specialization: 'Cloud Computing & DevOps',
    maxWeeklyHours: 18,
  },
  {
    email: 'anitha.venkatesh@smartcampus.edu.in',
    fullName: 'Prof. Anitha Venkatesh',
    phone: '9840100106',
    employeeCode: 'FAC-CSE-003',
    deptCode: 'CSE',
    designation: 'Assistant Professor',
    specialization: 'Operating Systems & Computer Networks',
    maxWeeklyHours: 18,
  },
  {
    email: 'prakash.iyer@smartcampus.edu.in',
    fullName: 'Dr. Prakash Iyer',
    phone: '9840100107',
    employeeCode: 'FAC-IT-001',
    deptCode: 'IT',
    designation: 'Professor & HOD',
    specialization: 'Network Security & Cryptography',
    maxWeeklyHours: 16,
  },
  {
    email: 'shalini.deshmukh@smartcampus.edu.in',
    fullName: 'Prof. Shalini Deshmukh',
    phone: '9840100108',
    employeeCode: 'FAC-IT-002',
    deptCode: 'IT',
    designation: 'Assistant Professor',
    specialization: 'Big Data & Web Technologies',
    maxWeeklyHours: 18,
  },
];

// Includes deliberate CGPA ties (9.10, 8.75, 8.40) to test deterministic tie-breaking in Phase 7.
const STUDENT_DATA: StudentSeed[] = [
  // CSBS (10)
  {
    email: 'aarav.sharma@smartcampus.edu.in',
    fullName: 'Aarav Sharma',
    phone: '9876500001',
    registerNumber: '24CSBS001',
    deptCode: 'CSBS',
    cgpa: 9.42,
  },
  {
    email: 'divya.nair@smartcampus.edu.in',
    fullName: 'Divya Nair',
    phone: '9876500002',
    registerNumber: '24CSBS002',
    deptCode: 'CSBS',
    cgpa: 9.1,
  },
  {
    email: 'karthik.rajan@smartcampus.edu.in',
    fullName: 'Karthik Rajan',
    phone: '9876500003',
    registerNumber: '24CSBS003',
    deptCode: 'CSBS',
    cgpa: 8.95,
  },
  {
    email: 'ananya.gupta@smartcampus.edu.in',
    fullName: 'Ananya Gupta',
    phone: '9876500004',
    registerNumber: '24CSBS004',
    deptCode: 'CSBS',
    cgpa: 8.75,
  },
  {
    email: 'rohit.verma@smartcampus.edu.in',
    fullName: 'Rohit Verma',
    phone: '9876500005',
    registerNumber: '24CSBS005',
    deptCode: 'CSBS',
    cgpa: 8.4,
  },
  {
    email: 'sneha.patel@smartcampus.edu.in',
    fullName: 'Sneha Patel',
    phone: '9876500006',
    registerNumber: '24CSBS006',
    deptCode: 'CSBS',
    cgpa: 8.15,
  },
  {
    email: 'vikram.balaji@smartcampus.edu.in',
    fullName: 'Vikram Balaji',
    phone: '9876500007',
    registerNumber: '24CSBS007',
    deptCode: 'CSBS',
    cgpa: 7.92,
  },
  {
    email: 'priya.chandran@smartcampus.edu.in',
    fullName: 'Priya Chandran',
    phone: '9876500008',
    registerNumber: '24CSBS008',
    deptCode: 'CSBS',
    cgpa: 7.68,
  },
  {
    email: 'aditya.joshi@smartcampus.edu.in',
    fullName: 'Aditya Joshi',
    phone: '9876500009',
    registerNumber: '24CSBS009',
    deptCode: 'CSBS',
    cgpa: 7.45,
  },
  {
    email: 'keerthi.mohan@smartcampus.edu.in',
    fullName: 'Keerthi Mohan',
    phone: '9876500010',
    registerNumber: '24CSBS010',
    deptCode: 'CSBS',
    cgpa: 7.12,
  },
  // CSE (10)
  {
    email: 'isha.kulkarni@smartcampus.edu.in',
    fullName: 'Isha Kulkarni',
    phone: '9876500011',
    registerNumber: '24CSE001',
    deptCode: 'CSE',
    cgpa: 9.55,
  },
  {
    email: 'siddharth.iyer@smartcampus.edu.in',
    fullName: 'Siddharth Iyer',
    phone: '9876500012',
    registerNumber: '24CSE002',
    deptCode: 'CSE',
    cgpa: 9.1,
  },
  {
    email: 'nithya.ram@smartcampus.edu.in',
    fullName: 'Nithya Ram',
    phone: '9876500013',
    registerNumber: '24CSE003',
    deptCode: 'CSE',
    cgpa: 8.88,
  },
  {
    email: 'arjun.reddy@smartcampus.edu.in',
    fullName: 'Arjun Reddy',
    phone: '9876500014',
    registerNumber: '24CSE004',
    deptCode: 'CSE',
    cgpa: 8.75,
  },
  {
    email: 'meghna.bose@smartcampus.edu.in',
    fullName: 'Meghna Bose',
    phone: '9876500015',
    registerNumber: '24CSE005',
    deptCode: 'CSE',
    cgpa: 8.52,
  },
  {
    email: 'rahul.sen@smartcampus.edu.in',
    fullName: 'Rahul Sen',
    phone: '9876500016',
    registerNumber: '24CSE006',
    deptCode: 'CSE',
    cgpa: 8.2,
  },
  {
    email: 'tanvi.mehta@smartcampus.edu.in',
    fullName: 'Tanvi Mehta',
    phone: '9876500017',
    registerNumber: '24CSE007',
    deptCode: 'CSE',
    cgpa: 7.84,
  },
  {
    email: 'pradeep.kumar@smartcampus.edu.in',
    fullName: 'Pradeep Kumar',
    phone: '9876500018',
    registerNumber: '24CSE008',
    deptCode: 'CSE',
    cgpa: 7.55,
  },
  {
    email: 'harini.s@smartcampus.edu.in',
    fullName: 'Harini Sundar',
    phone: '9876500019',
    registerNumber: '24CSE009',
    deptCode: 'CSE',
    cgpa: 7.3,
  },
  {
    email: 'nikhil.das@smartcampus.edu.in',
    fullName: 'Nikhil Das',
    phone: '9876500020',
    registerNumber: '24CSE010',
    deptCode: 'CSE',
    cgpa: 6.95,
  },
  // IT (10)
  {
    email: 'aishwarya.rao@smartcampus.edu.in',
    fullName: 'Aishwarya Rao',
    phone: '9876500021',
    registerNumber: '24IT001',
    deptCode: 'IT',
    cgpa: 9.28,
  },
  {
    email: 'varun.malhotra@smartcampus.edu.in',
    fullName: 'Varun Malhotra',
    phone: '9876500022',
    registerNumber: '24IT002',
    deptCode: 'IT',
    cgpa: 8.91,
  },
  {
    email: 'swathi.pillai@smartcampus.edu.in',
    fullName: 'Swathi Pillai',
    phone: '9876500023',
    registerNumber: '24IT003',
    deptCode: 'IT',
    cgpa: 8.64,
  },
  {
    email: 'kiran.goud@smartcampus.edu.in',
    fullName: 'Kiran Goud',
    phone: '9876500024',
    registerNumber: '24IT004',
    deptCode: 'IT',
    cgpa: 8.4,
  },
  {
    email: 'pooja.chavan@smartcampus.edu.in',
    fullName: 'Pooja Chavan',
    phone: '9876500025',
    registerNumber: '24IT005',
    deptCode: 'IT',
    cgpa: 8.05,
  },
  {
    email: 'manish.tiwari@smartcampus.edu.in',
    fullName: 'Manish Tiwari',
    phone: '9876500026',
    registerNumber: '24IT006',
    deptCode: 'IT',
    cgpa: 7.77,
  },
  {
    email: 'gayathri.v@smartcampus.edu.in',
    fullName: 'Gayathri Venkat',
    phone: '9876500027',
    registerNumber: '24IT007',
    deptCode: 'IT',
    cgpa: 7.48,
  },
  {
    email: 'ashwin.babu@smartcampus.edu.in',
    fullName: 'Ashwin Babu',
    phone: '9876500028',
    registerNumber: '24IT008',
    deptCode: 'IT',
    cgpa: 7.22,
  },
  {
    email: 'shruti.hegde@smartcampus.edu.in',
    fullName: 'Shruti Hegde',
    phone: '9876500029',
    registerNumber: '24IT009',
    deptCode: 'IT',
    cgpa: 6.88,
  },
  {
    email: 'deepak.yadav@smartcampus.edu.in',
    fullName: 'Deepak Yadav',
    phone: '9876500030',
    registerNumber: '24IT010',
    deptCode: 'IT',
    cgpa: 6.62,
  },
];

const DAILY_SLOTS = [
  { order: 1, period: 1, type: 'CLASS', label: 'Period 1', start: '09:00', end: '09:50' },
  { order: 2, period: 2, type: 'CLASS', label: 'Period 2', start: '09:50', end: '10:40' },
  {
    order: 3,
    period: null,
    type: 'MORNING_BREAK',
    label: 'Morning Break',
    start: '10:40',
    end: '10:55',
  },
  { order: 4, period: 3, type: 'CLASS', label: 'Period 3', start: '10:55', end: '11:45' },
  { order: 5, period: 4, type: 'CLASS', label: 'Period 4', start: '11:45', end: '12:35' },
  {
    order: 6,
    period: null,
    type: 'LUNCH_BREAK',
    label: 'Lunch Break',
    start: '12:35',
    end: '13:20',
  },
  { order: 7, period: 5, type: 'CLASS', label: 'Period 5', start: '13:20', end: '14:10' },
  { order: 8, period: 6, type: 'CLASS', label: 'Period 6', start: '14:10', end: '15:00' },
  { order: 9, period: 7, type: 'CLASS', label: 'Period 7', start: '15:00', end: '15:50' },
  { order: 10, period: 8, type: 'CLASS', label: 'Period 8', start: '15:50', end: '16:40' },
];

async function runSeed(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to run development seed script in production.');
    process.exit(1);
  }

  if (!isDatabaseConfigured()) {
    console.error(
      'Database credentials are missing. Configure backend/.env before running npm run db:seed.',
    );
    process.exit(1);
  }

  const dbArg = process.argv.find((arg) => arg.startsWith('--db='));
  const targetDb = dbArg ? dbArg.slice('--db='.length).trim() : env.DB_NAME;

  // Development-only password hashed securely via bcrypt (never stored in plaintext).
  const devPassword = env.SEED_DEFAULT_PASSWORD ?? 'Campus@Dev2026';
  const passwordHash = await bcrypt.hash(devPassword, 10);

  const pool = createStandalonePool(targetDb);
  const client = await pool.connect();

  try {
    console.log(`Seeding development data into "${targetDb}"...`);
    await client.query('BEGIN');

    // 1. Admin account
    const adminRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, phone)
       VALUES ($1, $2, $3, 'ADMIN', $4)
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id`,
      ['admin@smartcampus.edu.in', passwordHash, 'Meenakshi Sundaram', '9840000001'],
    );
    const adminUserId = adminRes.rows[0].id;

    // 2. Configurable academic defaults (campus_settings)
    const defaultSettings: Array<{ key: string; value: unknown; desc: string }> = [
      {
        key: 'default_department',
        value: 'CSBS',
        desc: 'Primary default department displayed on setup screens.',
      },
      {
        key: 'working_days',
        value: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        desc: 'Active college working days for timetable generation.',
      },
      {
        key: 'periods_per_day',
        value: 8,
        desc: 'Number of teaching periods scheduled per working day.',
      },
      {
        key: 'period_duration_minutes',
        value: 50,
        desc: 'Duration of each teaching period in minutes.',
      },
      {
        key: 'break_config',
        value: {
          morningBreak: { start: '10:40', end: '10:55' },
          lunchBreak: { start: '12:35', end: '13:20' },
        },
        desc: 'Default morning and lunch break timings.',
      },
      {
        key: 'elective_preference_limit',
        value: 3,
        desc: 'Maximum ranked elective choices allowed per student.',
      },
    ];

    for (const s of defaultSettings) {
      await client.query(
        `INSERT INTO campus_settings (setting_key, setting_value, description, updated_by)
         VALUES ($1, $2::jsonb, $3, $4)
         ON CONFLICT (setting_key) DO NOTHING`,
        [s.key, JSON.stringify(s.value), s.desc, adminUserId],
      );
    }

    // 3. Departments (3: CSBS, CSE, IT)
    const deptMap = new Map<string, string>();
    for (const d of DEPARTMENTS) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO departments (code, name, description)
         VALUES ($1, $2, $3)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [d.code, d.name, d.description],
      );
      deptMap.set(d.code, res.rows[0].id);
    }

    // 4. Semesters (current Sem 5 + upcoming Sem 6)
    const sem5Res = await client.query<{ id: string }>(
      `INSERT INTO semesters (academic_year, semester_number, label, start_date, end_date, is_current)
       VALUES ('2026-2027', 5, 'Semester 5 (Odd 2026-27)', '2026-07-15', '2026-11-30', TRUE)
       ON CONFLICT (academic_year, semester_number) DO UPDATE SET label = EXCLUDED.label
       RETURNING id`,
    );
    const sem5Id = sem5Res.rows[0].id;

    await client.query(
      `INSERT INTO semesters (academic_year, semester_number, label, start_date, end_date, is_current)
       VALUES ('2026-2027', 6, 'Semester 6 (Even 2026-27)', '2027-01-04', '2027-05-15', FALSE)
       ON CONFLICT (academic_year, semester_number) DO NOTHING`,
    );

    // 5. Sections (one primary section per department)
    const sectionMap = new Map<string, string>();
    for (const code of ['CSBS', 'CSE', 'IT']) {
      const deptId = deptMap.get(code)!;
      const res = await client.query<{ id: string }>(
        `INSERT INTO sections (department_id, semester_id, name, capacity)
         VALUES ($1, $2, 'A', 60)
         ON CONFLICT (department_id, semester_id, name) DO UPDATE SET capacity = EXCLUDED.capacity
         RETURNING id`,
        [deptId, sem5Id],
      );
      sectionMap.set(code, res.rows[0].id);
    }

    // 6. Faculty (8) + link HODs to departments
    const facultyMap = new Map<string, string>();
    const facultyUserMap = new Map<string, string>();
    for (const f of FACULTY_DATA) {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, phone)
         VALUES ($1, $2, $3, 'FACULTY', $4)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [f.email, passwordHash, f.fullName, f.phone],
      );
      const userId = userRes.rows[0].id;
      const deptId = deptMap.get(f.deptCode)!;

      const facRes = await client.query<{ id: string }>(
        `INSERT INTO faculty (user_id, employee_code, department_id, designation, specialization, max_weekly_hours)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (employee_code) DO UPDATE SET designation = EXCLUDED.designation
         RETURNING id`,
        [userId, f.employeeCode, deptId, f.designation, f.specialization, f.maxWeeklyHours],
      );
      facultyMap.set(f.employeeCode, facRes.rows[0].id);
      facultyUserMap.set(f.employeeCode, userId);

      if (f.designation.includes('HOD')) {
        await client.query(`UPDATE departments SET hod_user_id = $1 WHERE id = $2`, [
          userId,
          deptId,
        ]);
      }
    }

    // 7. Students (30)
    const studentUserIds: string[] = [];
    for (const s of STUDENT_DATA) {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, phone)
         VALUES ($1, $2, $3, 'STUDENT', $4)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [s.email, passwordHash, s.fullName, s.phone],
      );
      const userId = userRes.rows[0].id;
      studentUserIds.push(userId);

      await client.query(
        `INSERT INTO students (user_id, register_number, department_id, semester_id, section_id, admission_year, cgpa, is_elective_eligible)
         VALUES ($1, $2, $3, $4, $5, 2024, $6, TRUE)
         ON CONFLICT (register_number) DO UPDATE SET cgpa = EXCLUDED.cgpa`,
        [
          userId,
          s.registerNumber,
          deptMap.get(s.deptCode)!,
          sem5Id,
          sectionMap.get(s.deptCode)!,
          s.cgpa,
        ],
      );
    }

    // 8. Subjects (10: theory + labs across departments)
    const subjectSeeds = [
      {
        code: 'CB3501',
        name: 'Software Engineering & Agile Practices',
        dept: 'CSBS',
        type: 'THEORY',
        credits: 3,
        hours: 4,
        consec: false,
        len: 1,
        fac: 'FAC-CSBS-001',
      },
      {
        code: 'CB3502',
        name: 'Database Management Systems',
        dept: 'CSBS',
        type: 'THEORY',
        credits: 4,
        hours: 4,
        consec: false,
        len: 1,
        fac: 'FAC-CSBS-003',
      },
      {
        code: 'CB3503',
        name: 'Fundamentals of Management & Finance',
        dept: 'CSBS',
        type: 'THEORY',
        credits: 3,
        hours: 3,
        consec: false,
        len: 1,
        fac: 'FAC-CSBS-001',
      },
      {
        code: 'CB3511',
        name: 'DBMS & Web Application Lab',
        dept: 'CSBS',
        type: 'LAB',
        credits: 2,
        hours: 2,
        consec: true,
        len: 2,
        fac: 'FAC-CSBS-003',
      },
      {
        code: 'CS3501',
        name: 'Design and Analysis of Algorithms',
        dept: 'CSE',
        type: 'THEORY',
        credits: 4,
        hours: 4,
        consec: false,
        len: 1,
        fac: 'FAC-CSE-001',
      },
      {
        code: 'CS3502',
        name: 'Operating Systems',
        dept: 'CSE',
        type: 'THEORY',
        credits: 3,
        hours: 4,
        consec: false,
        len: 1,
        fac: 'FAC-CSE-003',
      },
      {
        code: 'CS3511',
        name: 'Systems & Cloud Computing Lab',
        dept: 'CSE',
        type: 'LAB',
        credits: 2,
        hours: 2,
        consec: true,
        len: 2,
        fac: 'FAC-CSE-002',
      },
      {
        code: 'IT3501',
        name: 'Computer Networks',
        dept: 'IT',
        type: 'THEORY',
        credits: 3,
        hours: 4,
        consec: false,
        len: 1,
        fac: 'FAC-IT-001',
      },
      {
        code: 'IT3502',
        name: 'Full-Stack Web Engineering',
        dept: 'IT',
        type: 'THEORY',
        credits: 3,
        hours: 3,
        consec: false,
        len: 1,
        fac: 'FAC-IT-002',
      },
      {
        code: 'IT3511',
        name: 'Network Security Lab',
        dept: 'IT',
        type: 'LAB',
        credits: 2,
        hours: 2,
        consec: true,
        len: 2,
        fac: 'FAC-IT-001',
      },
    ];

    for (const subj of subjectSeeds) {
      await client.query(
        `INSERT INTO subjects (
           code, name, department_id, semester_id, subject_type, credits,
           weekly_hours, requires_consecutive_periods, consecutive_length, assigned_faculty_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (code) DO NOTHING`,
        [
          subj.code,
          subj.name,
          deptMap.get(subj.dept)!,
          sem5Id,
          subj.type,
          subj.credits,
          subj.hours,
          subj.consec,
          subj.len,
          facultyMap.get(subj.fac)!,
        ],
      );
    }

    // 9. Classrooms (6: 4 lecture halls + 2 labs)
    const classrooms = [
      {
        code: 'CSBS-101',
        building: 'Academic Block A',
        floor: 1,
        type: 'LECTURE',
        capacity: 65,
        projector: true,
      },
      {
        code: 'CSBS-102',
        building: 'Academic Block A',
        floor: 1,
        type: 'LECTURE',
        capacity: 65,
        projector: true,
      },
      {
        code: 'CSE-201',
        building: 'Academic Block B',
        floor: 2,
        type: 'LECTURE',
        capacity: 70,
        projector: true,
      },
      {
        code: 'IT-301',
        building: 'Academic Block C',
        floor: 3,
        type: 'LECTURE',
        capacity: 60,
        projector: true,
      },
      {
        code: 'LAB-AI-01',
        building: 'Innovation Center',
        floor: 1,
        type: 'LAB',
        capacity: 45,
        projector: true,
      },
      {
        code: 'LAB-NET-02',
        building: 'Innovation Center',
        floor: 2,
        type: 'LAB',
        capacity: 40,
        projector: true,
      },
    ];

    for (const room of classrooms) {
      await client.query(
        `INSERT INTO classrooms (room_code, building, floor_number, room_type, capacity, has_projector, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)
         ON CONFLICT (room_code) DO NOTHING`,
        [room.code, room.building, room.floor, room.type, room.capacity, room.projector],
      );
    }

    // 10. Time Slots (Monday=1 to Saturday=6, 8 teaching periods + 2 breaks = 60 rows)
    const slotIds: string[] = [];
    for (let day = 1; day <= 6; day += 1) {
      for (const s of DAILY_SLOTS) {
        const res = await client.query<{ id: string }>(
          `INSERT INTO time_slots (day_of_week, slot_order, period_number, slot_type, label, start_time, end_time)
           VALUES ($1, $2, $3, $4, $5, $6::time, $7::time)
           ON CONFLICT (day_of_week, slot_order) DO UPDATE SET label = EXCLUDED.label
           RETURNING id`,
          [day, s.order, s.period, s.type, s.label, s.start, s.end],
        );
        if (s.type === 'CLASS') {
          slotIds.push(res.rows[0].id);
        }
      }
    }

    // Seed baseline faculty availability for all class slots
    for (const facId of facultyMap.values()) {
      for (const slotId of slotIds) {
        await client.query(
          `INSERT INTO faculty_availability (faculty_id, time_slot_id, is_available)
           VALUES ($1, $2, TRUE)
           ON CONFLICT (faculty_id, time_slot_id) DO NOTHING`,
          [facId, slotId],
        );
      }
    }

    // 11. Electives (5)
    const electiveDeadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const electives = [
      {
        code: 'EL-AI-501',
        title: 'Artificial Intelligence',
        description:
          'Search algorithms, knowledge representation, reasoning, and intelligent agent design.',
        fac: 'FAC-CSBS-002',
        capacity: 8,
        minCgpa: 7.0,
      },
      {
        code: 'EL-ML-502',
        title: 'Machine Learning',
        description:
          'Supervised and unsupervised learning, evaluation metrics, and practical model pipelines.',
        fac: 'FAC-CSBS-002',
        capacity: 8,
        minCgpa: 7.0,
      },
      {
        code: 'EL-CC-503',
        title: 'Cloud Computing',
        description:
          'Cloud architectures, containers, serverless platforms, and scalable deployment strategies.',
        fac: 'FAC-CSE-002',
        capacity: 8,
        minCgpa: 6.5,
      },
      {
        code: 'EL-BDA-504',
        title: 'Big Data Analytics',
        description:
          'Distributed storage, batch/stream processing, and business insights from large datasets.',
        fac: 'FAC-IT-002',
        capacity: 6,
        minCgpa: 6.5,
      },
      {
        code: 'EL-NS-505',
        title: 'Network Security',
        description:
          'Applied cryptography, TLS, firewalls, intrusion detection, and secure network protocols.',
        fac: 'FAC-IT-001',
        capacity: 6,
        minCgpa: 6.5,
      },
    ];

    for (const el of electives) {
      await client.query(
        `INSERT INTO electives (
           code, title, description, semester_id, faculty_id, seat_capacity,
           min_cgpa, eligible_department_codes, preference_deadline, registration_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, ARRAY['CSBS','CSE','IT'], $8, 'OPEN')
         ON CONFLICT (code) DO NOTHING`,
        [
          el.code,
          el.title,
          el.description,
          sem5Id,
          facultyMap.get(el.fac)!,
          el.capacity,
          el.minCgpa,
          electiveDeadline,
        ],
      );
    }

    // 12. Events (5: 4 upcoming, 1 completed)
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const events = [
      {
        title: 'Smart Campus Hackathon 2026',
        slug: 'smart-campus-hackathon-2026',
        description:
          '24-hour inter-department innovation sprint solving real college campus problems.',
        category: 'Hackathon',
        organizer: 'CSBS Innovation Hub',
        venue: 'Main Auditorium',
        startAt: new Date(now + 10 * dayMs).toISOString(),
        endAt: new Date(now + 11 * dayMs).toISOString(),
        deadline: new Date(now + 8 * dayMs).toISOString(),
        max: 120,
        status: 'UPCOMING',
      },
      {
        title: 'Applied AI & GenAI Workshop',
        slug: 'applied-ai-genai-workshop',
        description:
          'Hands-on session covering modern machine learning workflows and responsible AI.',
        category: 'Workshop',
        organizer: 'AI & Data Science Society',
        venue: 'Innovation Center Seminar Hall',
        startAt: new Date(now + 15 * dayMs).toISOString(),
        endAt: new Date(now + 15 * dayMs + 3 * 60 * 60 * 1000).toISOString(),
        deadline: new Date(now + 13 * dayMs).toISOString(),
        max: 80,
        status: 'UPCOMING',
      },
      {
        title: 'Cloud Deployment Bootcamp',
        slug: 'cloud-deployment-bootcamp',
        description:
          'Learn Docker, CI/CD pipelines, and PostgreSQL deployment on modern cloud platforms.',
        category: 'Bootcamp',
        organizer: 'Department of CSE',
        venue: 'LAB-AI-01',
        startAt: new Date(now + 21 * dayMs).toISOString(),
        endAt: new Date(now + 21 * dayMs + 4 * 60 * 60 * 1000).toISOString(),
        deadline: new Date(now + 19 * dayMs).toISOString(),
        max: 45,
        status: 'UPCOMING',
      },
      {
        title: 'Cyber Defense CTF Challenge',
        slug: 'cyber-defense-ctf-challenge',
        description:
          'Capture-the-flag competition exploring web security, cryptography, and packet analysis.',
        category: 'Competition',
        organizer: 'Cyber Security Forum',
        venue: 'LAB-NET-02',
        startAt: new Date(now + 28 * dayMs).toISOString(),
        endAt: new Date(now + 28 * dayMs + 5 * 60 * 60 * 1000).toISOString(),
        deadline: new Date(now + 25 * dayMs).toISOString(),
        max: 40,
        status: 'UPCOMING',
      },
      {
        title: 'CSBS Industry Orientation Day',
        slug: 'csbs-industry-orientation-day',
        description:
          'Completed orientation featuring alumni and industry mentors from IT and consulting.',
        category: 'Seminar',
        organizer: 'Department of CSBS',
        venue: 'Main Auditorium',
        startAt: new Date(now - 10 * dayMs).toISOString(),
        endAt: new Date(now - 10 * dayMs + 3 * 60 * 60 * 1000).toISOString(),
        deadline: new Date(now - 12 * dayMs).toISOString(),
        max: 150,
        status: 'COMPLETED',
      },
    ];

    const firstEventRes = { id: '' };
    for (const ev of events) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO events (
           title, slug, description, category, organizer_name, organizer_user_id,
           venue, start_at, end_at, registration_deadline, max_participants, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title
         RETURNING id`,
        [
          ev.title,
          ev.slug,
          ev.description,
          ev.category,
          ev.organizer,
          adminUserId,
          ev.venue,
          ev.startAt,
          ev.endAt,
          ev.deadline,
          ev.max,
          ev.status,
        ],
      );
      if (!firstEventRes.id) {
        firstEventRes.id = res.rows[0].id;
      }
    }

    // 13. Clubs (3)
    const clubs = [
      {
        name: 'CSBS Innovation Hub',
        slug: 'csbs-innovation-hub',
        category: 'Product & Strategy',
        description:
          'Build real campus products combining software engineering and business thinking.',
        fac: 'FAC-CSBS-001',
        schedule: 'Every Wednesday, 4:00 PM',
      },
      {
        name: 'AI & Data Science Society',
        slug: 'ai-data-science-society',
        category: 'Technical',
        description:
          'Weekly paper reading, Kaggle sprints, and applied machine learning workshops.',
        fac: 'FAC-CSBS-002',
        schedule: 'Every Friday, 3:30 PM',
      },
      {
        name: 'Cyber Security Forum',
        slug: 'cyber-security-forum',
        category: 'Security',
        description: 'Ethical hacking labs, CTF practice sessions, and secure coding clinics.',
        fac: 'FAC-IT-001',
        schedule: 'Every Saturday, 10:00 AM',
      },
    ];

    const clubIds: string[] = [];
    for (const c of clubs) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO clubs (name, slug, category, description, faculty_coordinator_id, meeting_schedule, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [c.name, c.slug, c.category, c.description, facultyMap.get(c.fac)!, c.schedule],
      );
      clubIds.push(res.rows[0].id);
    }

    // Seed a few sample event registrations, club memberships, and welcome notifications
    for (const uid of studentUserIds.slice(0, 5)) {
      await client.query(
        `INSERT INTO event_registrations (event_id, user_id, status)
         VALUES ($1, $2, 'REGISTERED')
         ON CONFLICT (event_id, user_id) DO NOTHING`,
        [firstEventRes.id, uid],
      );
      await client.query(
        `INSERT INTO club_memberships (club_id, user_id, member_role)
         VALUES ($1, $2, 'MEMBER')
         ON CONFLICT (club_id, user_id) DO NOTHING`,
        [clubIds[0], uid],
      );
    }

    const existingWelcome = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM notifications WHERE title = 'Welcome to Smart Campus Utility Hub'`,
    );
    if (Number(existingWelcome.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO notifications (user_id, title, message, notification_type, related_url)
         VALUES ($1, 'Welcome to Smart Campus Utility Hub', 'Your campus portal database is initialized and ready for Phase 3 authentication.', 'SYSTEM', '/')`,
        [adminUserId],
      );
    }

    const existingSeedAudit = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM audit_logs WHERE action = 'DEV_SEED_COMPLETED'`,
    );
    if (Number(existingSeedAudit.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'DEV_SEED_COMPLETED', 'DATABASE', $2, $3::jsonb)`,
        [
          adminUserId,
          targetDb,
          JSON.stringify({ students: 30, faculty: 8, departments: 3, subjects: 10, electives: 5 }),
        ],
      );
    }

    await client.query('COMMIT');
    console.log(`Seed complete for "${targetDb}". All records are idempotent and bcrypt-hashed.`);
    console.log(
      'Note: Dev-only login password is documented in docs/DATABASE.md (never logged here).',
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

runSeed().catch((error) => {
  console.error('Seed failed:', getSafeDatabaseErrorMessage(error));
  if (error instanceof Error && error.message && !('code' in error)) {
    console.error('Detail:', error.message);
  }
  process.exit(1);
});
