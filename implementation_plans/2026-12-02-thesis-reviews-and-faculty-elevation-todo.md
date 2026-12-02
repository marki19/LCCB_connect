# Thesis Reviews & Faculty Read Elevation — Task List

Tracks: [2026-12-02-thesis-reviews-and-faculty-elevation.md](./2026-12-02-thesis-reviews-and-faculty-elevation.md)

## Open Decision
- [ ] Confirm scoring instrument: single `1–5` rating vs. 5 ISO/IEC 25010 dimensions

## Phase 1 — Prerequisite: Fix `createNotifications` (~30 min)
- [ ] Fix 3 `createNotifications(...)` call sites in `backend/controllers/documentAccessController.js`
- [ ] Add/run unit test confirming notifications persist on document access events

## Phase 2 — Schema & Model (~2 h)
- [ ] Create `backend/migrations/066_thesis_reviews.sql` (table, constraints, indexes, RLS policies)
- [ ] Apply `066_thesis_reviews.sql` directly and verify constraints
- [ ] Create `backend/models/thesisReviewModel.js` (upsert, list, summary, queue, delete)

## Phase 3 — Attachment Read-Path Elevation (~1 h)
- [ ] Add verified same-department `faculty` branch to `public.can_read_attachment` (after `guest` hard-deny)
- [ ] Add guest-denial regression test (guest with matching `department_id` still denied)

## Phase 4 — API & `requireFaculty` Wiring (~2 h)
- [ ] Add Zod validation schemas in `backend/validation/index.js`
- [ ] Create `backend/controllers/thesisReviewController.js` & router (`requireFaculty` on `POST` + `/reviews/queue`)
- [ ] Mount routes in `backend/app.js` and add route authorization tests

## Phase 5 — Author Panel (~3 h)
- [ ] Add collapsed-by-default **Faculty Feedback** card on `frontend/app/post/[id].tsx`
- [ ] Surface institutional *"Endorsed by the <Dept> Department"* badge when `endorsed` is true

## Phase 6 — Faculty Review Form & Queue (~3 h)
- [ ] Build `ThesisReviewModal.tsx` (rating/ISO sliders + 20-char min opinion + edit support)
- [ ] Add **Review / Reviewed — edit** trigger on `frontend/app/post/[id].tsx`
- [ ] Build Faculty Review Queue screen for unreviewed department theses
- [ ] Run `cd frontend; npx tsc --noEmit` and end-to-end verification
