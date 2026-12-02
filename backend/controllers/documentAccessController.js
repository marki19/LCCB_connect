const documentAccessModel = require("../models/documentAccessModel");
const notificationService = require("../services/notificationService");

const ERROR_STATUS = {
  POST_NOT_FOUND: 404,
  NOT_FOUND: 404,
  SELF_REQUEST: 400,
  DUPLICATE_REQUEST: 409,
  ALREADY_DECIDED: 409,
  FORBIDDEN: 403,
  GUEST_DENIED: 403,
};

function handleModelError(res, err, next) {
  const status = ERROR_STATUS[err?.code];
  if (status) {
    return res.status(status).json({ error: err.message, code: err.code });
  }
  return next(err);
}

const getStatus = async (req, res, next) => {
  try {
    const viewerId = req.user?.id || null;
    const viewerRole = req.profile?.role || req.user?.role || null;
    const state = await documentAccessModel.getViewerAccessState(
      req.params.postId,
      viewerId,
      viewerRole
    );
    if (!state) {
      return res.status(404).json({ error: "Document post not found" });
    }
    return res.json(state);
  } catch (err) {
    return next(err);
  }
};

const requestAccess = async (req, res, next) => {
  try {
    const role = String(req.profile?.role || req.user?.role || "").toLowerCase();
    if (role === "guest") {
      return res.status(403).json({
        error: "Guest accounts cannot request full document access",
        code: "GUEST_DENIED",
      });
    }

    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (reason.length < 3 || reason.length > 500) {
      return res.status(400).json({ error: "Reason must be between 3 and 500 characters" });
    }

    const result = await documentAccessModel.createRequest(
      req.params.postId,
      req.user.id,
      reason
    );

    const requesterName = req.profile?.full_name || req.profile?.username || "A classmate";
    await notificationService
      .createNotifications([result.authorId], {
        actorId: req.user.id,
        type: "document_access_request",
        targetId: req.params.postId,
        message: `${requesterName} requested full access to "${result.postTitle}"`,
      })
      .catch(() => {});

    return res.status(201).json(result.request);
  } catch (err) {
    return handleModelError(res, err, next);
  }
};

const listIncoming = async (req, res, next) => {
  try {
    const postId = typeof req.query.postId === "string" ? req.query.postId : null;
    const data = await documentAccessModel.listIncomingForOwner(req.user.id, postId);
    return res.json(data);
  } catch (err) {
    return next(err);
  }
};

const listOutgoing = async (req, res, next) => {
  try {
    const rows = await documentAccessModel.listOutgoingForUser(req.user.id);
    return res.json({ requests: rows });
  } catch (err) {
    return next(err);
  }
};

const decideRequest = async (req, res, next) => {
  try {
    const { decision, max_opens, expires_in_days, note } = req.body || {};
    if (decision !== "approved" && decision !== "declined") {
      return res.status(400).json({ error: "decision must be 'approved' or 'declined'" });
    }

    const result = await documentAccessModel.decideRequest(req.params.id, req.user.id, {
      decision,
      maxOpens: max_opens,
      expiresInDays: expires_in_days,
      note: typeof note === "string" ? note.trim().slice(0, 300) : null,
    });

    await notificationService
      .createNotifications([result.requesterId], {
        actorId: req.user.id,
        type: decision === "approved" ? "document_access_approved" : "document_access_declined",
        targetId: result.request.post_id,
        message:
          decision === "approved"
            ? `Your access request for "${result.postTitle}" was approved.`
            : `Your access request for "${result.postTitle}" was declined.`,
      })
      .catch(() => {});

    return res.json(result);
  } catch (err) {
    return handleModelError(res, err, next);
  }
};

const revokeGrant = async (req, res, next) => {
  try {
    const result = await documentAccessModel.revokeGrant(req.params.id, req.user.id);
    await notificationService
      .createNotifications([result.userId], {
        actorId: req.user.id,
        type: "document_access_revoked",
        targetId: result.grant.post_id,
        message: `Your access to "${result.postTitle}" was revoked by the owner.`,
      })
      .catch(() => {});
    return res.json(result.grant);
  } catch (err) {
    return handleModelError(res, err, next);
  }
};

module.exports = {
  getStatus,
  requestAccess,
  listIncoming,
  listOutgoing,
  decideRequest,
  revokeGrant,
};
