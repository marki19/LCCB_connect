# Thesis Reviews & Faculty Read Elevation — Task List

Tracks: [2026-12-02-thesis-reviews-and-faculty-elevation.md](./2026-12-02-thesis-reviews-and-faculty-elevation.md)

## Open Decision
- [x] Scoring instrument: 5 ISO/IEC 25010 dimensions + `endorsed` boolean (`rating >= 4`)

## Phase 1 — Prerequisite: Fix `createNotifications` (~30 min)
- [x] Fix 3 `createNotifications(...)` call sites in `backend/controllers/documentAccessController.js`

## Phase 2 — Schema & Model (~2 h)
- [x] Create `backend/migrations/066_thesis_reviews.sql` (table, ISO 25010 columns, constraints, indexes, RLS policies)
- [x] Apply `066_thesis_reviews.sql` directly (`OK`)
- [x] Create `backend/models/thesisReviewModel.js` (upsert, list, summary, queue, delete)

## Phase 3 — Attachment Read-Path Elevation (~1 h)
- [x] Add verified same-department `faculty` branch to `public.can_read_attachment` (after `guest` hard-deny)
- [x] Update `documentAccessModel.js` (`getViewerAccessState`) to match `can_read_attachment`

## Phase 4 — API & `requireFaculty` Wiring (~2 h)
- [x] Add `thesisReviewSubmitSchema` in `backend/validation/index.js`
- [x] Create `backend/controllers/thesisReviewController.js` & `backend/routes/thesisReviewRouter.js` (`requireFaculty` on `POST` + `/reviews/queue`)
- [x] Mount routes in `backend/app.js`

## Phase 5 — Author Panel (~3 h)
- [x] Add collapsed-by-default **Faculty Feedback** card (`FacultyFeedbackCard.tsx`) on `frontend/app/post/[id].tsx`
- [x] Surface institutional *"Endorsed by the <Dept> Department"* badge (`DepartmentEndorsementBadge`)

## Phase 6 — Faculty Review Form & Queue (~3 h)
- [x] Build `ThesisReviewModal.tsx` (5 ISO 25010 sliders + 20-char min opinion + edit/delete support)
- [x] Add **Review thesis / Reviewed — edit** trigger on `frontend/app/post/[id].tsx`
- [x] Build Faculty Review Queue screen (`frontend/app/reviews/queue.tsx`) + Settings sidebar link
- [x] Run `cd frontend; npx tsc --noEmit` (exit 0)
