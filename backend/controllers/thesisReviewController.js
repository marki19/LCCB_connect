const thesisReviewModel = require("../models/thesisReviewModel");
const notificationService = require("../services/notificationService");
const { isAdmin, isSuperAdmin } = require("../middleware/auth");

const isCampusAdmin = (req) => isAdmin(req) || isSuperAdmin(req);

const normalizeRole = (role) => String(role || "").toLowerCase().replace(/[-_]/g, "");

const isFacultyRole = (role) => normalizeRole(role) === "faculty";

async function loadThesisOr404(req, res) {
  const thesis = await thesisReviewModel.getThesisForReview(req.params.id);
  if (!thesis) {
    res.status(404).json({ error: "Post not found" });
    return null;
  }
  if (thesis.kind !== "repository" || thesis.repository_type !== "thesis") {
    res.status(400).json({ error: "Reviews are only supported on thesis posts" });
    return null;
  }
  return thesis;
}

function canFacultyReviewThesis(profile, thesis) {
  if (!profile) return false;
  if (["admin", "superadmin"].includes(normalizeRole(profile.role))) return true;
  if (!isFacultyRole(profile.role)) return false;
  if (profile.verification_status !== "verified") return false;
  if (!thesis.author_department_id) return true;
  if (!profile.department_id) return false;
  return String(profile.department_id) === String(thesis.author_department_id);
}

const getReviews = async (req, res, next) => {
  try {
    const thesis = await loadThesisOr404(req, res);
    if (!thesis) return;

    const viewerId = req.user.id;
    const isAuthor = String(thesis.author_id) === String(viewerId);
    const admin = isCampusAdmin(req);
    const faculty = isFacultyRole(req.profile?.role);

    if (!isAuthor && !admin && !faculty) {
      return res.status(403).json({ error: "Forbidden: insufficient permissions to view thesis reviews" });
    }

    const [reviews, summary] = await Promise.all([
      thesisReviewModel.listReviewsForPost(thesis.id, { viewerId, isAuthor, isAdmin: admin }),
      thesisReviewModel.getReviewSummary(thesis.id),
    ]);

    return res.json({
      reviews,
      summary,
      can_review: !isAuthor && canFacultyReviewThesis(req.profile, thesis),
    });
  } catch (err) {
    return next(err);
  }
};

const getSummary = async (req, res, next) => {
  try {
    const thesis = await loadThesisOr404(req, res);
    if (!thesis) return;

    const summary = await thesisReviewModel.getReviewSummary(thesis.id);
    const isAuthor = String(thesis.author_id) === String(req.user.id);
    if (!isAuthor && !isCampusAdmin(req)) {
      return res.json({
        endorsed: summary.endorsed,
        department_name: thesis.department_name || null,
      });
    }
    return res.json({
      ...summary,
      department_name: thesis.department_name || null,
    });
  } catch (err) {
    return next(err);
  }
};

const upsertReview = async (req, res, next) => {
  try {
    const thesis = await loadThesisOr404(req, res);
    if (!thesis) return;

    if (String(thesis.author_id) === String(req.user.id)) {
      return res.status(400).json({ error: "Authors cannot review their own thesis" });
    }

    if (!canFacultyReviewThesis(req.profile, thesis)) {
      return res.status(403).json({
        error: "Forbidden: only verified faculty in the author's department (or campus admins) may review this thesis",
      });
    }

    const {
      rating,
      functional_suitability,
      reliability,
      usability,
      security,
      maintainability,
      opinion,
      recommendations,
      suggestions,
      side_notes,
    } = req.body;

    const review = await thesisReviewModel.upsertReview({
      postId: thesis.id,
      reviewerId: req.user.id,
      rating,
      functionalSuitability: functional_suitability,
      reliability,
      usability,
      security,
      maintainability,
      opinion,
      recommendations,
      suggestions,
      sideNotes: side_notes,
    });

    const reviewerName = req.profile?.full_name || req.profile?.username || "A faculty member";
    const postTitle = thesis.title ? `"${thesis.title}"` : "your thesis";
    await notificationService
      .createNotifications([thesis.author_id], {
        actorId: req.user.id,
        type: "thesis_review",
        targetId: thesis.id,
        departmentId: thesis.author_department_id || null,
        departmentName: thesis.department_name || null,
        message: `${reviewerName} submitted a faculty review on ${postTitle}.`,
      })
      .catch(() => {});

    return res.status(201).json(review);
  } catch (err) {
    return next(err);
  }
};

const deleteReview = async (req, res, next) => {
  try {
    const thesis = await loadThesisOr404(req, res);
    if (!thesis) return;

    const deleted = await thesisReviewModel.deleteReview(thesis.id, req.params.rid, {
      actorId: req.user.id,
      isAdmin: isCampusAdmin(req),
    });
    if (!deleted) {
      return res.status(404).json({ error: "Review not found or outside your permissions" });
    }
    return res.json({ deleted: true, id: deleted.id });
  } catch (err) {
    return next(err);
  }
};

const getQueue = async (req, res, next) => {
  try {
    const admin = isCampusAdmin(req);
    const departmentId = admin ? null : req.profile?.department_id || null;
    if (!admin && !departmentId) {
      return res.status(403).json({ error: "Forbidden: no department assigned" });
    }
    const rawLimit = parseInt(req.query.limit || "25", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 25;
    const cursor = typeof req.query.cursor === "string" ? req.query.cursor : null;

    const items = await thesisReviewModel.listReviewQueue({
      departmentId,
      reviewerId: req.user.id,
      limit,
      cursor,
    });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getReviews,
  getSummary,
  upsertReview,
  deleteReview,
  getQueue,
};
