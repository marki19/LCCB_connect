-- 063_note_visibility.sql
--
-- Per-user visibility for profile status notes (60-char bubble over avatar).
--
--   public  — anyone, including guests
--   friends — the author's accepted friends only (default)
--   custom  — the specific friends listed in profile_note_audience
--   private — the author only
--
-- Every user-facing note read (profile header, friends list, conversations)
-- calls public.visible_note(author_id, viewer_id) so visibility is enforced
-- in one place.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS note_visibility public.content_visibility NOT NULL DEFAULT 'friends';

CREATE TABLE IF NOT EXISTS public.profile_note_audience (
  owner_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (owner_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_profile_note_audience_user
  ON public.profile_note_audience (user_id);

CREATE OR REPLACE FUNCTION public.visible_note(author_id TEXT, viewer_id TEXT)
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT CASE
    WHEN p.note IS NULL THEN NULL
    WHEN viewer_id IS NOT NULL AND p.id = viewer_id THEN p.note
    WHEN p.note_visibility = 'public' THEN p.note
    WHEN p.note_visibility = 'friends'
      AND viewer_id IS NOT NULL
      AND public.is_friend(p.id, viewer_id) THEN p.note
    WHEN p.note_visibility = 'custom'
      AND viewer_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.profile_note_audience a
        WHERE a.owner_id = p.id AND a.user_id = viewer_id
      ) THEN p.note
    ELSE NULL
  END
  FROM public.profiles p
  WHERE p.id = author_id;
$$;

REVOKE ALL ON FUNCTION public.visible_note(TEXT, TEXT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.visible_note(TEXT, TEXT) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.visible_note(TEXT, TEXT) FROM authenticated;
  END IF;
END $$;

COMMIT;
