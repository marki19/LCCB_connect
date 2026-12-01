const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const documentAccessController = require("../controllers/documentAccessController");

router.get(
  "/posts/:postId/status",
  auth.optionalAuth,
  (req, res, next) => (req.user ? auth.loadProfile(req, res, next) : next()),
  documentAccessController.getStatus
);

router.post(
  "/posts/:postId/requests",
  auth.requireAuth,
  auth.loadProfile,
  auth.requireActiveAccount,
  auth.requireContentAccess,
  documentAccessController.requestAccess
);

router.get(
  "/requests/incoming",
  auth.requireAuth,
  auth.loadProfile,
  auth.requireActiveAccount,
  documentAccessController.listIncoming
);

router.get(
  "/requests/outgoing",
  auth.requireAuth,
  auth.loadProfile,
  auth.requireActiveAccount,
  documentAccessController.listOutgoing
);

router.post(
  "/requests/:id/decision",
  auth.requireAuth,
  auth.loadProfile,
  auth.requireActiveAccount,
  documentAccessController.decideRequest
);

router.post(
  "/grants/:id/revoke",
  auth.requireAuth,
  auth.loadProfile,
  auth.requireActiveAccount,
  documentAccessController.revokeGrant
);

module.exports = router;
