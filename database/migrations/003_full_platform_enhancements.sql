-- =============================================================================
-- Migration: 003_full_platform_enhancements.sql
-- Project:   Smart Campus Utility Hub (CSBS)
-- Notes:     Non-destructive additive migration supporting Phases 4-9:
--            - Student rejection reason & user notification preferences
--            - Classroom department association
--            - Elective registration open window & configurable max preferences
--            - Club membership approval workflow & club announcements
--            - Optional event -> club relationship
--            - Timetable metadata & conflict report storage
--            Never drops tables or modifies existing records destructively.
-- =============================================================================

-- 1. User account metadata & notification preferences
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS notification_preferences JSONB NOT NULL
  DEFAULT '{"timetable": true, "elective": true, "event": true, "club": true, "announcement": true}'::jsonb;

-- 2. Optional department association on classrooms
ALTER TABLE classrooms
  ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id) ON DELETE SET NULL;

-- 3. Elective window & preference limit configuration
ALTER TABLE electives
  ADD COLUMN IF NOT EXISTS registration_opens_at TIMESTAMPTZ;

ALTER TABLE electives
  ADD COLUMN IF NOT EXISTS max_preferences SMALLINT NOT NULL DEFAULT 3;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_electives_max_preferences'
  ) THEN
    ALTER TABLE electives
      ADD CONSTRAINT chk_electives_max_preferences
      CHECK (max_preferences BETWEEN 1 AND 10);
  END IF;
END;
$$;

-- 4. Timetable metadata & conflict summary
ALTER TABLE timetables
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE timetables
  ADD COLUMN IF NOT EXISTS conflict_summary JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 5. Club membership approval workflow (existing seeded members stay APPROVED)
ALTER TABLE club_memberships
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'APPROVED';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_club_memberships_status'
  ) THEN
    ALTER TABLE club_memberships
      ADD CONSTRAINT chk_club_memberships_status
      CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'));
  END IF;
END;
$$;

-- 6. Club announcements table
CREATE TABLE IF NOT EXISTS club_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  author_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_club_announcements_updated_at ON club_announcements;
CREATE TRIGGER trg_club_announcements_updated_at
  BEFORE UPDATE ON club_announcements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7. Optional link between events and hosting club
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES clubs(id) ON DELETE SET NULL;

-- 8. Additional indexes for dashboards, approvals, and reports
CREATE INDEX IF NOT EXISTS idx_classrooms_dept ON classrooms(department_id);
CREATE INDEX IF NOT EXISTS idx_club_memberships_status ON club_memberships(club_id, status);
CREATE INDEX IF NOT EXISTS idx_club_announcements_club ON club_announcements(club_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_club ON events(club_id);
CREATE INDEX IF NOT EXISTS idx_elective_prefs_submitted ON elective_preferences(semester_id, submitted_at ASC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- 9. Default campus settings rows (safe ON CONFLICT DO NOTHING)
INSERT INTO campus_settings (setting_key, setting_value, description)
VALUES
  ('college_info', '{"name": "Smart Campus Institute of Technology", "departmentFocus": "CSBS", "academicYear": "2026-2027"}'::jsonb, 'Institution profile displayed on reports and printouts.'),
  ('max_faculty_weekly_hours', '18'::jsonb, 'Default weekly teaching load cap per faculty member.'),
  ('notifications_config', '{"enabled": true, "pollIntervalSeconds": 45}'::jsonb, 'In-app notification polling settings.')
ON CONFLICT (setting_key) DO NOTHING;
