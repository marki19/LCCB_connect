const db = require("../db");

/**
 * Resolves a post + its primary document attachment and checks viewer's
 * current access state (owner, active grant, pending request, preview keys).
 */
async function getViewerAccessState(postId, viewerId, viewerRole = null) {
  const postRes = await db.query(
    `SELECT p.id, p.author_id, p.title, p.kind, p.repository_type,
            (
              SELECT json_agg(json_build_object(
                'id', a.id,
                'storage_key', a.storage_key,
                'file_name', a.file_name,
                'mime_type', a.mime_type,
                'size_bytes', a.size_bytes,
                'preview_keys', COALESCE(a.preview_keys, '[]'::jsonb),
                'page_count', a.page_count
              ) ORDER BY a.sort_order)
              FROM public.post_attachments a
              WHERE a.post_id = p.id
            ) AS attachments
       FROM public.visible_posts($2::text) p
      WHERE p.id = $1::uuid AND p.deleted_at IS NULL
      LIMIT 1`,
    [postId, viewerId || null]
  );

  const post = postRes.rows[0];
  if (!post) return null;

  const isGuest = !viewerId || String(viewerRole || "").toLowerCase() === "guest";
  const isOwner = Boolean(viewerId && String(post.author_id) === String(viewerId));
  const isAdmin = Boolean(
    viewerId && ["admin", "superadmin"].includes(String(viewerRole || "").toLowerCase())
  );

  const attachments = Array.isArray(post.attachments) ? post.attachments : [];
  const docAttachment =
    attachments.find((a) => !String(a.mime_type || "").startsWith("image/")) || null;

  let activeGrant = null;
  let pendingRequest = null;

  if (!isGuest && !isOwner) {
    const grantRes = await db.query(
      `SELECT id, max_opens, opens_used, expires_at, created_at
         FROM public.document_grants
        WHERE post_id = $1::uuid
          AND user_id = $2
          AND revoked_at IS NULL
          AND expires_at > now()
          AND opens_used < max_opens
        ORDER BY created_at DESC
        LIMIT 1`,
      [postId, String(viewerId)]
    );
    activeGrant = grantRes.rows[0] || null;

    const reqRes = await db.query(
      `SELECT id, status, reason, submitted_at, decided_at, decision_note
         FROM public.document_access_requests
        WHERE post_id = $1::uuid
          AND requester_id = $2
        ORDER BY submitted_at DESC
        LIMIT 1`,
      [postId, String(viewerId)]
    );
    pendingRequest = reqRes.rows[0] || null;
  }

  let canReadFull = !isGuest && (isOwner || isAdmin || Boolean(activeGrant));
  if (!canReadFull && !isGuest && docAttachment?.storage_key) {
    const canRes = await db.query(
      `SELECT public.can_read_attachment($1::text, $2::text) AS allowed`,
      [String(viewerId), String(docAttachment.storage_key)]
    );
    canReadFull = Boolean(canRes.rows[0]?.allowed);
  }

  return {
    postId: post.id,
    isOwner,
    isGuest,
    canReadFull,
    grant: activeGrant,
    latestRequest: pendingRequest,
    previewKeys: Array.isArray(docAttachment?.preview_keys) ? docAttachment.preview_keys : [],
    pageCount: docAttachment?.page_count ?? null,
    attachment: docAttachment,
  };
}

async function createRequest(postId, requesterId, reason) {
  return db.withTransaction(async (client) => {
    const postRes = await client.query(
      `SELECT p.id, p.author_id, p.title
         FROM public.visible_posts($2::text) p
        WHERE p.id = $1::uuid AND p.deleted_at IS NULL
        LIMIT 1`,
      [postId, requesterId]
    );
    const post = postRes.rows[0];
    if (!post) {
      const err = new Error("Post not found or not visible");
      err.code = "POST_NOT_FOUND";
      throw err;
    }

    if (String(post.author_id) === String(requesterId)) {
      const err = new Error("You already own this document");
      err.code = "SELF_REQUEST";
      throw err;
    }

    const attRes = await client.query(
      `SELECT id FROM public.post_attachments
        WHERE post_id = $1::uuid AND mime_type NOT LIKE 'image/%'
        ORDER BY sort_order ASC
        LIMIT 1`,
      [postId]
    );
    const attachmentId = attRes.rows[0]?.id || null;

    const existingRes = await client.query(
      `SELECT id FROM public.document_access_requests
        WHERE post_id = $1::uuid AND requester_id = $2 AND status = 'pending'
        LIMIT 1`,
      [postId, requesterId]
    );
    if (existingRes.rows.length > 0) {
      const err = new Error("You already have a pending access request for this document");
      err.code = "DUPLICATE_REQUEST";
      throw err;
    }

    const insertRes = await client.query(
      `INSERT INTO public.document_access_requests (post_id, attachment_id, requester_id, reason)
       VALUES ($1::uuid, $2::uuid, $3, $4)
       RETURNING *`,
      [postId, attachmentId, requesterId, reason]
    );

    return {
      request: insertRes.rows[0],
      authorId: post.author_id,
      postTitle: post.title || "Document",
    };
  });
}

async function listIncomingForOwner(ownerId, postId = null) {
  const params = [ownerId];
  const postFilter = postId ? `AND r.post_id = $2::uuid` : "";
  if (postId) params.push(postId);

  const reqRes = await db.query(
    `SELECT r.*,
            p.title AS post_title,
            json_build_object(
              'id', pr.id,
              'username', pr.username,
              'full_name', pr.full_name,
              'avatar_url', pr.avatar_url,
              'department_name', d.name
            ) AS requester
       FROM public.document_access_requests r
       JOIN public.posts p ON p.id = r.post_id
       JOIN public.profiles pr ON pr.id = r.requester_id
       LEFT JOIN public.departments d ON d.id = pr.department_id
      WHERE p.author_id = $1
        AND p.deleted_at IS NULL
        ${postFilter}
      ORDER BY (r.status = 'pending') DESC, r.submitted_at DESC
      LIMIT 100`,
    params
  );

  const grantParams = [ownerId];
  const grantPostFilter = postId ? `AND g.post_id = $2::uuid` : "";
  if (postId) grantParams.push(postId);

  const grantRes = await db.query(
    `SELECT g.*,
            p.title AS post_title,
            json_build_object(
              'id', pr.id,
              'username', pr.username,
              'full_name', pr.full_name,
              'avatar_url', pr.avatar_url,
              'department_name', d.name
            ) AS grantee
       FROM public.document_grants g
       JOIN public.posts p ON p.id = g.post_id
       JOIN public.profiles pr ON pr.id = g.user_id
       LEFT JOIN public.departments d ON d.id = pr.department_id
      WHERE p.author_id = $1
        AND p.deleted_at IS NULL
        AND g.revoked_at IS NULL
        AND g.expires_at > now()
        ${grantPostFilter}
      ORDER BY g.created_at DESC
      LIMIT 100`,
    grantParams
  );

  return {
    requests: reqRes.rows,
    grants: grantRes.rows,
  };
}

async function listOutgoingForUser(requesterId) {
  const { rows } = await db.query(
    `SELECT r.*,
            p.title AS post_title,
            json_build_object(
              'id', pr.id,
              'username', pr.username,
              'full_name', pr.full_name,
              'avatar_url', pr.avatar_url
            ) AS owner,
            (
              SELECT json_build_object(
                'id', g.id,
                'max_opens', g.max_opens,
                'opens_used', g.opens_used,
                'expires_at', g.expires_at,
                'revoked_at', g.revoked_at
              )
              FROM public.document_grants g
              WHERE g.request_id = r.id
              ORDER BY g.created_at DESC
              LIMIT 1
            ) AS grant
       FROM public.document_access_requests r
       JOIN public.posts p ON p.id = r.post_id
       JOIN public.profiles pr ON pr.id = p.author_id
      WHERE r.requester_id = $1
        AND p.deleted_at IS NULL
      ORDER BY r.submitted_at DESC
      LIMIT 100`,
    [requesterId]
  );
  return rows;
}

async function decideRequest(
  requestId,
  ownerId,
  { decision, maxOpens = 3, expiresInDays = 7, note = null }
) {
  return db.withTransaction(async (client) => {
    const reqRes = await client.query(
      `SELECT r.*, p.author_id, p.title AS post_title
         FROM public.document_access_requests r
         JOIN public.posts p ON p.id = r.post_id
        WHERE r.id = $1::uuid
        FOR UPDATE`,
      [requestId]
    );
    const reqRow = reqRes.rows[0];
    if (!reqRow) {
      const err = new Error("Access request not found");
      err.code = "NOT_FOUND";
      throw err;
    }

    // Uploader-only approval rule
    if (String(reqRow.author_id) !== String(ownerId)) {
      const err = new Error("Only the document uploader can approve or decline requests");
      err.code = "FORBIDDEN";
      throw err;
    }

    if (reqRow.status !== "pending") {
      const err = new Error("This request has already been decided");
      err.code = "ALREADY_DECIDED";
      throw err;
    }

    // Hard-deny guests even if an owner attempts approval
    if (decision === "approved") {
      const requesterRes = await client.query(
        `SELECT role FROM public.profiles WHERE id = $1`,
        [reqRow.requester_id]
      );
      if (String(requesterRes.rows[0]?.role || "").toLowerCase() === "guest") {
        const err = new Error("Guest accounts cannot be granted full document access");
        err.code = "GUEST_DENIED";
        throw err;
      }
    }

    const updatedReqRes = await client.query(
      `UPDATE public.document_access_requests
          SET status = $1,
              decided_at = now(),
              decided_by = $2,
              decision_note = $3
        WHERE id = $4::uuid
        RETURNING *`,
      [decision, ownerId, note, requestId]
    );

    let grant = null;
    if (decision === "approved") {
      const clampedOpens = Math.min(100, Math.max(1, parseInt(maxOpens, 10) || 3));
      const clampedDays = Math.min(365, Math.max(1, parseInt(expiresInDays, 10) || 7));
      const grantRes = await client.query(
        `INSERT INTO public.document_grants (request_id, post_id, user_id, granted_by, max_opens, expires_at)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, now() + ($6 || ' days')::interval)
         RETURNING *`,
        [requestId, reqRow.post_id, reqRow.requester_id, ownerId, clampedOpens, String(clampedDays)]
      );
      grant = grantRes.rows[0];
    }

    return {
      request: updatedReqRes.rows[0],
      grant,
      requesterId: reqRow.requester_id,
      postTitle: reqRow.post_title || "Document",
    };
  });
}

async function revokeGrant(grantId, ownerId) {
  return db.withTransaction(async (client) => {
    const grantRes = await client.query(
      `SELECT g.*, p.author_id, p.title AS post_title
         FROM public.document_grants g
         JOIN public.posts p ON p.id = g.post_id
        WHERE g.id = $1::uuid
        FOR UPDATE`,
      [grantId]
    );
    const grant = grantRes.rows[0];
    if (!grant) {
      const err = new Error("Grant not found");
      err.code = "NOT_FOUND";
      throw err;
    }
    if (String(grant.author_id) !== String(ownerId)) {
      const err = new Error("Only the document uploader can revoke access");
      err.code = "FORBIDDEN";
      throw err;
    }

    const updatedGrantRes = await client.query(
      `UPDATE public.document_grants
          SET revoked_at = now()
        WHERE id = $1::uuid
        RETURNING *`,
      [grantId]
    );

    if (grant.request_id) {
      await client.query(
        `UPDATE public.document_access_requests
            SET status = 'revoked'
          WHERE id = $1::uuid`,
        [grant.request_id]
      );
    }

    return {
      grant: updatedGrantRes.rows[0],
      userId: grant.user_id,
      postTitle: grant.post_title || "Document",
    };
  });
}

module.exports = {
  getViewerAccessState,
  createRequest,
  listIncomingForOwner,
  listOutgoingForUser,
  decideRequest,
  revokeGrant,
};
