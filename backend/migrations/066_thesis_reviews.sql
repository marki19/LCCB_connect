-- 066_thesis_reviews.sql
--
-- Faculty Thesis Reviews (ISO/IEC 25010 5-dimension appraisal + endorsement)
-- and verified same-department faculty attachment read elevation.
--
-- Idempotent: safe to run more than once.
-- Apply with: node scripts/run-sql.js migrations/066_thesis_reviews.sql

BEGIN;

-- ---- 1. thesis_reviews table ----------------------------------------------

CREATE TABLE IF NOT EXISTS public.thesis_reviews (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id                UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  reviewer_id            TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  functional_suitability SMALLINT NOT NULL CHECK (functional_suitability BETWEEN 1 AND 5),
  reliability            SMALLINT NOT NULL CHECK (reliability BETWEEN 1 AND 5),
  usability              SMALLINT NOT NULL CHECK (usability BETWEEN 1 AND 5),
  security               SMALLINT NOT NULL CHECK (security BETWEEN 1 AND 5),
  maintainability        SMALLINT NOT NULL CHECK (maintainability BETWEEN 1 AND 5),
  rating                 NUMERIC(3,2) NOT NULL CHECK (rating BETWEEN 1 AND 5),
  endorsed               BOOLEAN NOT NULL DEFAULT FALSE,
  opinion                TEXT NOT NULL CHECK (char_length(opinion) BETWEEN 20 AND 2000),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_thesis_review UNIQUE (post_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_thesis_reviews_post
  ON public.thesis_reviews (post_id);

CREATE INDEX IF NOT EXISTS idx_thesis_reviews_reviewer
  ON public.thesis_reviews (reviewer_id, updated_at DESC);

-- ---- 2. Row Level Security ------------------------------------------------

ALTER TABLE public.thesis_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "thesis_reviews_read_own_or_author_or_admin" ON public.thesis_reviews;
CREATE POLICY "thesis_reviews_read_own_or_author_or_admin" ON public.thesis_reviews
  FOR SELECT TO authenticated
  USING (
    reviewer_id = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = thesis_reviews.post_id
        AND p.author_id = auth.uid()::text
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles pr
      WHERE pr.id = auth.uid()::text
        AND LOWER(COALESCE(pr.role, '')) IN ('admin', 'superadmin')
    )
  );

DROP POLICY IF EXISTS "thesis_reviews_insert_own" ON public.thesis_reviews;
CREATE POLICY "thesis_reviews_insert_own" ON public.thesis_reviews
  FOR INSERT TO authenticated
  WITH CHECK (reviewer_id = auth.uid()::text);

DROP POLICY IF EXISTS "thesis_reviews_update_own" ON public.thesis_reviews;
CREATE POLICY "thesis_reviews_update_own" ON public.thesis_reviews
  FOR UPDATE TO authenticated
  USING (reviewer_id = auth.uid()::text)
  WITH CHECK (reviewer_id = auth.uid()::text);

DROP POLICY IF EXISTS "thesis_reviews_delete_own_or_admin" ON public.thesis_reviews;
CREATE POLICY "thesis_reviews_delete_own_or_admin" ON public.thesis_reviews
  FOR DELETE TO authenticated
  USING (
    reviewer_id = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.profiles pr
      WHERE pr.id = auth.uid()::text
        AND LOWER(COALESCE(pr.role, '')) IN ('admin', 'superadmin')
    )
  );

-- ---- 3. Elevate verified same-department faculty in can_read_attachment ----
-- Hard-denies guests first (unchanged), then allows admin/superadmin, owner,
-- verified same-department faculty on active theses, or valid document grants.

CREATE OR REPLACE FUNCTION public.can_read_attachment(viewer_id TEXT, target_storage_key TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT CASE
    WHEN viewer_id IS NULL OR target_storage_key IS NULL THEN FALSE
    WHEN EXISTS (
      SELECT 1 FROM public.profiles v
      WHERE v.id = viewer_id AND LOWER(COALESCE(v.role, 'student')) = 'guest'
    ) THEN FALSE
    WHEN EXISTS (
      SELECT 1 FROM public.profiles v
      WHERE v.id = viewer_id AND LOWER(COALESCE(v.role, '')) IN ('admin', 'superadmin')
    ) THEN TRUE
    WHEN EXISTS (
      SELECT 1
      FROM public.post_attachments a
      JOIN public.posts p ON p.id = a.post_id
      WHERE a.storage_key = target_storage_key
        AND p.deleted_at IS NULL
        AND p.author_id = viewer_id
    ) THEN TRUE
    WHEN EXISTS (
      SELECT 1
      FROM public.profiles v
      JOIN public.post_attachments a ON a.storage_key = target_storage_key
      JOIN public.posts p ON p.id = a.post_id
      WHERE v.id = viewer_id
        AND LOWER(COALESCE(v.role, '')) = 'faculty'
        AND v.verification_status = 'verified'
        AND p.deleted_at IS NULL
        AND p.kind = 'repository'
        AND p.repository_type = 'thesis'
        AND v.department_id IS NOT NULL
        AND p.author_department_id = v.department_id
    ) THEN TRUE
    WHEN EXISTS (
      SELECT 1
      FROM public.post_attachments a
      JOIN public.posts p ON p.id = a.post_id
      JOIN public.document_grants g ON g.post_id = p.id
      WHERE a.storage_key = target_storage_key
        AND p.deleted_at IS NULL
        AND g.user_id = viewer_id
        AND g.revoked_at IS NULL
        AND g.expires_at > now()
        AND g.opens_used < g.max_opens
    ) THEN TRUE
    ELSE FALSE
  END;
$$;

COMMIT;
