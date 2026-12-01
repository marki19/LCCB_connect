-- 064_document_access.sql
--
-- Gated document/thesis access requests, bounded time/open grants,
-- and preview metadata on post_attachments.

BEGIN;

ALTER TABLE public.post_attachments
  ADD COLUMN IF NOT EXISTS preview_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS page_count INTEGER;

CREATE TABLE IF NOT EXISTS public.document_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  attachment_id UUID REFERENCES public.post_attachments(id) ON DELETE CASCADE,
  requester_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'declined', 'revoked')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT REFERENCES public.profiles(id),
  decision_note TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_access_req_pending_unique
  ON public.document_access_requests (post_id, requester_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_doc_access_req_post
  ON public.document_access_requests (post_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_doc_access_req_requester
  ON public.document_access_requests (requester_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.document_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID REFERENCES public.document_access_requests(id) ON DELETE SET NULL,
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  granted_by TEXT NOT NULL REFERENCES public.profiles(id),
  max_opens INTEGER NOT NULL DEFAULT 3 CHECK (max_opens >= 1 AND max_opens <= 100),
  opens_used INTEGER NOT NULL DEFAULT 0 CHECK (opens_used >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_opened_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doc_grants_post_user
  ON public.document_grants (post_id, user_id, revoked_at, expires_at);

ALTER TABLE public.document_access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_grants ENABLE ROW LEVEL SECURITY;

-- Single source of truth for reading private attachment bytes.
-- Hard-denies guests (role = 'guest') even if a grant row existed.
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

REVOKE ALL ON FUNCTION public.can_read_attachment(TEXT, TEXT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.can_read_attachment(TEXT, TEXT) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.can_read_attachment(TEXT, TEXT) FROM authenticated;
  END IF;
END $$;

COMMIT;
