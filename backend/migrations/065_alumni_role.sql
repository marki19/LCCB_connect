-- 063_alumni_role.sql
-- Add `alumni` as a campus role.
--
-- Why
--   Graduates keep their LCCB identity but lose the school mailbox, so the
--   `student` form (department + course + year level) does not describe them and
--   the OTP has to go to a personal address. Alumni therefore get their own role
--   with their own review path, instead of being pushed into `guest`.
--
-- Evidence an alumnus proves
--   name, student ID (last used), birthdate — the same identity fields the
--   registrar's alumni list is keyed on. Department, course, and year level are
--   deliberately NULL: a graduate's department may no longer exist and the
--   reviewer verifies against the record, not the current catalog.
--
-- Who reviews
--   Campus admins and superadmins (`services/verificationPolicy.js`
--   REVIEWER_SCOPE). Department admins do not: an alumnus has no department to
--   scope their queue to.
--
-- Idempotent: safe to run more than once.
-- Run with:  node scripts/migrate.js

BEGIN;

-- ---- 1. Allow role = 'alumni' ----------------------------------------------

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_role;

ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_role CHECK (
    role IS NULL OR role IN (
      'guest',
      'user',
      'student',
      'alumni',
      'faculty',
      'departmentAdmin',
      'department_admin',
      'admin',
      'superadmin',
      'superAdmin'
    )
  );

-- ---- 2. The verification request shape for alumni --------------------------
-- Re-states the 047 constraint and adds the alumni branch. Keeping one
-- constraint that lists every role means an unknown role cannot reach the queue.

ALTER TABLE public.profile_verification_requests
  DROP CONSTRAINT IF EXISTS chk_verification_role_shape;

ALTER TABLE public.profile_verification_requests
  ADD CONSTRAINT chk_verification_role_shape CHECK (
    role = ANY (ARRAY['student','alumni','faculty','departmentAdmin','admin'])
    AND (
      (
        role = 'student'
        AND department_id IS NOT NULL
        AND course_id IS NOT NULL
        AND year_level IS NOT NULL
      )
      OR (
        role = 'alumni'
        AND department_id IS NULL
        AND course_id IS NULL
        AND year_level IS NULL
      )
      OR (
        role = ANY (ARRAY['faculty','departmentAdmin'])
        AND department_id IS NOT NULL
        AND course_id IS NULL
        AND year_level IS NULL
      )
      OR (
        role = 'admin'
        AND department_id IS NULL
        AND course_id IS NULL
        AND year_level IS NULL
      )
    )
  );

COMMIT;
