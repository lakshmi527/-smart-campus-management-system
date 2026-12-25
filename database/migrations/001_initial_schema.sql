-- =============================================================================
-- Migration: 001_initial_schema.sql
-- Project:   Smart Campus Utility Hub (CSBS)
-- Database:  PostgreSQL 17 (smart_campus_db)
-- Notes:     Safe, additive initial schema. Does NOT drop existing databases.
--            Uses UUID primary keys, foreign keys, CHECK/UNIQUE constraints,
--            indexes, and automatic updated_at triggers.
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid() (built-in on PG 13+, kept explicit).
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared trigger function to automatically refresh updated_at on row updates.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. campus_settings (Admin-configurable academic defaults; avoids hardcoding)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS campus_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key VARCHAR(80) NOT NULL UNIQUE,
  setting_value JSONB NOT NULL,
  description TEXT,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. users (Authentication & shared profile fields for all roles)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE CHECK (email = LOWER(email)),
  password_hash TEXT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('STUDENT', 'FACULTY', 'ADMIN')),
  phone VARCHAR(20),
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE campus_settings
  DROP CONSTRAINT IF EXISTS fk_campus_settings_updated_by;
ALTER TABLE campus_settings
  ADD CONSTRAINT fk_campus_settings_updated_by
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL;

-- -----------------------------------------------------------------------------
-- 3. departments (e.g., CSBS, CSE, IT)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(15) NOT NULL UNIQUE CHECK (code = UPPER(code)),
  name VARCHAR(150) NOT NULL UNIQUE,
  description TEXT,
  hod_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. semesters
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year VARCHAR(20) NOT NULL,
  semester_number SMALLINT NOT NULL CHECK (semester_number BETWEEN 1 AND 8),
  label VARCHAR(60) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_semesters_dates CHECK (end_date > start_date),
  CONSTRAINT uq_semesters_year_number UNIQUE (academic_year, semester_number)
);

-- -----------------------------------------------------------------------------
-- 5. sections (e.g., CSBS Sem 5 Section A)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  name VARCHAR(20) NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_sections_dept_sem_name UNIQUE (department_id, semester_id, name)
);

-- -----------------------------------------------------------------------------
-- 6. students (Academic fields isolated from user self-service profile edits)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  register_number VARCHAR(30) NOT NULL UNIQUE,
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
  admission_year SMALLINT NOT NULL CHECK (admission_year BETWEEN 2000 AND 2100),
  cgpa NUMERIC(4,2) NOT NULL DEFAULT 0.00 CHECK (cgpa >= 0.00 AND cgpa <= 10.00),
  is_elective_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. faculty
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS faculty (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  employee_code VARCHAR(30) NOT NULL UNIQUE,
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  designation VARCHAR(80) NOT NULL,
  specialization VARCHAR(150),
  max_weekly_hours SMALLINT NOT NULL DEFAULT 18 CHECK (max_weekly_hours BETWEEN 1 AND 40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 8. subjects
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  subject_type VARCHAR(20) NOT NULL CHECK (subject_type IN ('THEORY', 'LAB', 'ELECTIVE')),
  credits NUMERIC(3,1) NOT NULL CHECK (credits > 0 AND credits <= 10),
  weekly_hours SMALLINT NOT NULL CHECK (weekly_hours BETWEEN 1 AND 12),
  requires_consecutive_periods BOOLEAN NOT NULL DEFAULT FALSE,
  consecutive_length SMALLINT NOT NULL DEFAULT 1 CHECK (consecutive_length BETWEEN 1 AND 4),
  assigned_faculty_id UUID REFERENCES faculty(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 9. classrooms (Lecture halls, labs, seminar halls)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(20) NOT NULL UNIQUE,
  building VARCHAR(80) NOT NULL,
  floor_number SMALLINT NOT NULL DEFAULT 0,
  room_type VARCHAR(20) NOT NULL CHECK (room_type IN ('LECTURE', 'LAB', 'SEMINAR_HALL')),
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  has_projector BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 10. time_slots (Working days, period timings, morning & lunch breaks)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS time_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  slot_order SMALLINT NOT NULL CHECK (slot_order BETWEEN 1 AND 20),
  period_number SMALLINT CHECK (period_number IS NULL OR period_number BETWEEN 1 AND 12),
  slot_type VARCHAR(20) NOT NULL CHECK (slot_type IN ('CLASS', 'MORNING_BREAK', 'LUNCH_BREAK')),
  label VARCHAR(40) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_time_slots_order CHECK (end_time > start_time),
  CONSTRAINT uq_time_slots_day_order UNIQUE (day_of_week, slot_order)
);

-- -----------------------------------------------------------------------------
-- 11. faculty_availability
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS faculty_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
  time_slot_id UUID NOT NULL REFERENCES time_slots(id) ON DELETE CASCADE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  notes VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_faculty_availability UNIQUE (faculty_id, time_slot_id)
);

-- -----------------------------------------------------------------------------
-- 12. timetables (Draft / Published / Archived versions per section)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS timetables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
  title VARCHAR(120) NOT NULL,
  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_timetables_section_sem_ver UNIQUE (section_id, semester_id, version_number)
);

-- Only one PUBLISHED timetable allowed per (section_id, semester_id) at a time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_timetables_one_published_per_section
  ON timetables (section_id, semester_id)
  WHERE status = 'PUBLISHED';

-- -----------------------------------------------------------------------------
-- 13. timetable_entries
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS timetable_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timetable_id UUID NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
  time_slot_id UUID NOT NULL REFERENCES time_slots(id) ON DELETE RESTRICT,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  faculty_id UUID NOT NULL REFERENCES faculty(id) ON DELETE RESTRICT,
  classroom_id UUID NOT NULL REFERENCES classrooms(id) ON DELETE RESTRICT,
  is_lab_block BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_timetable_entries_slot UNIQUE (timetable_id, time_slot_id)
);

-- -----------------------------------------------------------------------------
-- 14. electives
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS electives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  code VARCHAR(20) NOT NULL UNIQUE,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  faculty_id UUID REFERENCES faculty(id) ON DELETE SET NULL,
  seat_capacity INTEGER NOT NULL CHECK (seat_capacity > 0),
  min_cgpa NUMERIC(4,2) NOT NULL DEFAULT 0.00 CHECK (min_cgpa >= 0.00 AND min_cgpa <= 10.00),
  eligible_department_codes TEXT[] NOT NULL DEFAULT ARRAY['CSBS', 'CSE', 'IT'],
  preference_deadline TIMESTAMPTZ NOT NULL,
  registration_status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
    CHECK (registration_status IN ('DRAFT', 'OPEN', 'CLOSED', 'ALLOCATED', 'PUBLISHED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 15. elective_preferences (Ranked student choices per semester)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS elective_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  elective_id UUID NOT NULL REFERENCES electives(id) ON DELETE CASCADE,
  preference_rank SMALLINT NOT NULL CHECK (preference_rank BETWEEN 1 AND 10),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_elective_pref_rank UNIQUE (student_id, semester_id, preference_rank),
  CONSTRAINT uq_elective_pref_choice UNIQUE (student_id, semester_id, elective_id)
);

-- -----------------------------------------------------------------------------
-- 16. elective_allocations (Max one allocated elective per student per semester)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS elective_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  elective_id UUID NOT NULL REFERENCES electives(id) ON DELETE RESTRICT,
  allocated_rank SMALLINT CHECK (allocated_rank IS NULL OR allocated_rank BETWEEN 1 AND 10),
  allocation_status VARCHAR(20) NOT NULL DEFAULT 'ALLOCATED'
    CHECK (allocation_status IN ('ALLOCATED', 'PUBLISHED', 'WAITLIST_PROMOTED', 'CANCELLED')),
  cgpa_snapshot NUMERIC(4,2) NOT NULL CHECK (cgpa_snapshot >= 0.00 AND cgpa_snapshot <= 10.00),
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_elective_alloc_student_sem UNIQUE (student_id, semester_id)
);

-- -----------------------------------------------------------------------------
-- 17. waitlists (Ordered fallback queue when elective seats fill up)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS waitlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  elective_id UUID NOT NULL REFERENCES electives(id) ON DELETE CASCADE,
  waitlist_position INTEGER NOT NULL CHECK (waitlist_position > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'WAITING'
    CHECK (status IN ('WAITING', 'PROMOTED', 'EXPIRED', 'REMOVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_waitlists_student_elective UNIQUE (student_id, elective_id)
);

-- -----------------------------------------------------------------------------
-- 18. events
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  category VARCHAR(50) NOT NULL,
  organizer_name VARCHAR(120) NOT NULL,
  organizer_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  venue VARCHAR(150) NOT NULL,
  image_url TEXT,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  registration_deadline TIMESTAMPTZ NOT NULL,
  max_participants INTEGER NOT NULL CHECK (max_participants > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'UPCOMING'
    CHECK (status IN ('DRAFT', 'UPCOMING', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_events_time CHECK (end_at > start_at),
  CONSTRAINT chk_events_deadline CHECK (registration_deadline <= start_at)
);

-- -----------------------------------------------------------------------------
-- 19. event_registrations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'REGISTERED'
    CHECK (status IN ('REGISTERED', 'CANCELLED', 'ATTENDED')),
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_registrations_unique UNIQUE (event_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 20. clubs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL UNIQUE,
  slug VARCHAR(140) NOT NULL UNIQUE,
  category VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  faculty_coordinator_id UUID REFERENCES faculty(id) ON DELETE SET NULL,
  meeting_schedule VARCHAR(120),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 21. club_memberships
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS club_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_role VARCHAR(20) NOT NULL DEFAULT 'MEMBER'
    CHECK (member_role IN ('MEMBER', 'COORDINATOR', 'LEAD')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_club_memberships_unique UNIQUE (club_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 22. notifications
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  notification_type VARCHAR(40) NOT NULL
    CHECK (notification_type IN ('TIMETABLE', 'ELECTIVE', 'EVENT', 'CLUB', 'ANNOUNCEMENT', 'SYSTEM')),
  related_url VARCHAR(255),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 23. audit_logs (Immutable log of important admin/system events)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(80),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- Performance Indexes (Foreign keys, common filters, sorts)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_students_dept_sem ON students(department_id, semester_id);
CREATE INDEX IF NOT EXISTS idx_students_cgpa_desc ON students(cgpa DESC);
CREATE INDEX IF NOT EXISTS idx_faculty_dept ON faculty(department_id);
CREATE INDEX IF NOT EXISTS idx_subjects_dept_sem ON subjects(department_id, semester_id);
CREATE INDEX IF NOT EXISTS idx_timetable_entries_faculty_slot ON timetable_entries(faculty_id, time_slot_id);
CREATE INDEX IF NOT EXISTS idx_timetable_entries_room_slot ON timetable_entries(classroom_id, time_slot_id);
CREATE INDEX IF NOT EXISTS idx_elective_prefs_elective ON elective_preferences(elective_id);
CREATE INDEX IF NOT EXISTS idx_elective_allocs_elective ON elective_allocations(elective_id);
CREATE INDEX IF NOT EXISTS idx_waitlists_elective_status_pos ON waitlists(elective_id, status, waitlist_position);
CREATE INDEX IF NOT EXISTS idx_events_status_start ON events(status, start_at);
CREATE INDEX IF NOT EXISTS idx_event_regs_event_status ON event_registrations(event_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc ON audit_logs(created_at DESC);

-- -----------------------------------------------------------------------------
-- updated_at Triggers (Safe to re-run with DROP TRIGGER IF EXISTS)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'campus_settings',
    'users',
    'departments',
    'semesters',
    'sections',
    'students',
    'faculty',
    'subjects',
    'classrooms',
    'time_slots',
    'faculty_availability',
    'timetables',
    'timetable_entries',
    'electives',
    'elective_preferences',
    'elective_allocations',
    'waitlists',
    'events',
    'event_registrations',
    'clubs',
    'club_memberships',
    'notifications'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;
