-- 067_faculty_null_dept_theses.sql
-- Allow verified faculty to read active theses whose author_department_id is NULL
-- in addition to theses in their own department (guest denial still wins first).

BEGIN;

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
        AND (
          p.author_department_id IS NULL
          OR (v.department_id IS NOT NULL AND p.author_department_id = v.department_id)
        )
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
