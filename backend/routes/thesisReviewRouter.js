const express = require("express");
const router = express.Router();
const controller = require("../controllers/thesisReviewController");
const auth = require("../middleware/auth");
const { validate, thesisReviewSubmitSchema } = require("../validation");

// Mounted at /api behind requireAuth + loadProfile + requireActiveAccount + requireContentAccess.
router.get("/reviews/queue", ...auth.requireFaculty, controller.getQueue);
router.get("/posts/:id/reviews/summary", controller.getSummary);
router.get("/posts/:id/reviews", controller.getReviews);
router.post(
  "/posts/:id/reviews",
  ...auth.requireFaculty,
  validate(thesisReviewSubmitSchema),
  controller.upsertReview
);
router.delete("/posts/:id/reviews/:rid", controller.deleteReview);

module.exports = router;
