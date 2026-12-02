const db = require("../db");

async function getThesisForReview(postId) {
  const res = await db.query(
    `SELECT p.id, p.author_id, p.title, p.kind, p.repository_type,
            p.author_department_id, d.name AS department_name
       FROM public.posts p
       LEFT JOIN public.departments d ON d.id = p.author_department_id
      WHERE p.id = $1::uuid AND p.deleted_at IS NULL
      LIMIT 1;`,
    [postId]
  );
  return res.rows[0] || null;
}

async function upsertReview({
  postId,
  reviewerId,
  functionalSuitability,
  reliability,
  usability,
  security,
  maintainability,
  opinion,
}) {
  const sum =
    Number(functionalSuitability) +
    Number(reliability) +
    Number(usability) +
    Number(security) +
    Number(maintainability);
  const rating = Number((sum / 5).toFixed(2));
  const endorsed = rating >= 4;

  const res = await db.query(
    `INSERT INTO public.thesis_reviews (
       post_id, reviewer_id,
       functional_suitability, reliability, usability, security, maintainability,
       rating, endorsed, opinion
     )
     VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (post_id, reviewer_id) DO UPDATE SET
       functional_suitability = EXCLUDED.functional_suitability,
       reliability            = EXCLUDED.reliability,
       usability              = EXCLUDED.usability,
       security               = EXCLUDED.security,
       maintainability        = EXCLUDED.maintainability,
       rating                 = EXCLUDED.rating,
       endorsed               = EXCLUDED.endorsed,
       opinion                = EXCLUDED.opinion,
       updated_at             = now()
     RETURNING *;`,
    [
      postId,
      reviewerId,
      functionalSuitability,
      reliability,
      usability,
      security,
      maintainability,
      rating,
      endorsed,
      opinion,
    ]
  );
  return res.rows[0];
}

async function listReviewsForPost(postId, { viewerId, isAuthor = false, isAdmin = false } = {}) {
  const params = [postId];
  let scopeClause = "";
  if (!isAuthor && !isAdmin) {
    params.push(viewerId);
    scopeClause = `AND r.reviewer_id = $${params.length}`;
  }

  const res = await db.query(
    `SELECT r.id, r.post_id, r.reviewer_id,
            r.functional_suitability, r.reliability, r.usability, r.security, r.maintainability,
            r.rating::float8 AS rating, r.endorsed, r.opinion,
            r.created_at, r.updated_at,
            pr.full_name AS reviewer_name,
            pr.username AS reviewer_username,
            d.name AS reviewer_department
       FROM public.thesis_reviews r
       JOIN public.profiles pr ON pr.id = r.reviewer_id
       LEFT JOIN public.departments d ON d.id = pr.department_id
      WHERE r.post_id = $1::uuid
        ${scopeClause}
      ORDER BY r.updated_at DESC;`,
    params
  );
  return res.rows;
}

async function getReviewSummary(postId) {
  const res = await db.query(
    `SELECT COUNT(*)::int AS review_count,
            ROUND(AVG(rating)::numeric, 2)::float8 AS mean_rating,
            BOOL_OR(endorsed) AS endorsed,
            ROUND(AVG(functional_suitability)::numeric, 2)::float8 AS functional_suitability,
            ROUND(AVG(reliability)::numeric, 2)::float8 AS reliability,
            ROUND(AVG(usability)::numeric, 2)::float8 AS usability,
            ROUND(AVG(security)::numeric, 2)::float8 AS security,
            ROUND(AVG(maintainability)::numeric, 2)::float8 AS maintainability
       FROM public.thesis_reviews
      WHERE post_id = $1::uuid;`,
    [postId]
  );
  const row = res.rows[0] || {};
  return {
    review_count: row.review_count || 0,
    mean_rating: row.mean_rating ?? null,
    endorsed: Boolean(row.endorsed),
    dimensions: {
      functional_suitability: row.functional_suitability ?? null,
      reliability: row.reliability ?? null,
      usability: row.usability ?? null,
      security: row.security ?? null,
      maintainability: row.maintainability ?? null,
    },
  };
}

async function listReviewQueue({ departmentId = null, reviewerId, limit = 25, cursor = null }) {
  const params = [reviewerId];
  const conditions = [
    `p.deleted_at IS NULL`,
    `p.kind = 'repository'`,
    `p.repository_type = 'thesis'`,
    `p.author_id <> $1`,
    `NOT EXISTS (
       SELECT 1 FROM public.thesis_reviews r
        WHERE r.post_id = p.id AND r.reviewer_id = $1
     )`,
  ];

  if (departmentId) {
    params.push(departmentId);
    conditions.push(`p.author_department_id = $${params.length}::uuid`);
  }
  if (cursor) {
    params.push(cursor);
    conditions.push(`p.created_at < $${params.length}::timestamptz`);
  }

  params.push(limit);
  const res = await db.query(
    `SELECT p.id, p.title, p.content, p.author_id, p.author_department_id,
            p.created_at,
            pr.full_name AS author_name,
            pr.username AS author_username,
            d.name AS department_name
       FROM public.posts p
       LEFT JOIN public.profiles pr ON pr.id = p.author_id
       LEFT JOIN public.departments d ON d.id = p.author_department_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY p.created_at DESC
      LIMIT $${params.length};`,
    params
  );
  return res.rows;
}

async function deleteReview(postId, reviewId, { actorId, isAdmin = false }) {
  const params = [reviewId, postId];
  let ownerClause = "";
  if (!isAdmin) {
    params.push(actorId);
    ownerClause = `AND reviewer_id = $${params.length}`;
  }
  const res = await db.query(
    `DELETE FROM public.thesis_reviews
      WHERE id = $1::uuid AND post_id = $2::uuid ${ownerClause}
      RETURNING id;`,
    params
  );
  return res.rows[0] || null;
}

module.exports = {
  getThesisForReview,
  upsertReview,
  listReviewsForPost,
  getReviewSummary,
  listReviewQueue,
  deleteReview,
};
