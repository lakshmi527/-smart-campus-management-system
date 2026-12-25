-- =============================================================================
-- Migration: 002_auth_security.sql
-- Project:   Smart Campus Utility Hub (CSBS)
-- Notes:     Non-destructive migration adding session invalidation support
--            (token_version), password_changed_at, and account approval status
--            for secure student self-registration.
--            Existing seeded accounts default to 'APPROVED'.
-- =============================================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_status VARCHAR(20) NOT NULL DEFAULT 'APPROVED';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_users_token_version_positive'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT chk_users_token_version_positive CHECK (token_version >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_users_account_status'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT chk_users_account_status
      CHECK (account_status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'));
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_users_account_status ON users(account_status);
