# Thesis Reviews & Faculty Read Elevation Implementation Plan

## Goal Description

Elevate `faculty` from a passive profile label into an authoritative academic reviewer role by introducing:
1. **Thesis Reviews (`public.thesis_reviews`)**: One private, editable, one-way appraisal per `(post_id, reviewer_id)` pair for theses (`kind = 'repository'` and `repository_type = 'thesis'`), plus an optional **Department Endorsement** signal (`endorsed = rating >= 4`) that surfaces institutionally without naming individual reviewers.
2. **Faculty Attachment Read Elevation (`public.can_read_attachment`)**: A narrowly scoped read-path elevation allowing verified `faculty` in the same department as the thesis author to read private thesis attachments directly, while preserving the hard `guest` denial first.
3. **Notification Prerequisite Fix**: Fixing the 3 `documentAccessController.js` call sites that pass a single object to `notificationService.createNotifications(adminIds, payload)`, ensuring both document-access and thesis-review notifications actually persist.

## User Review Required

> [!IMPORTANT]
> **Open Question — Scoring Instrument (Schema-Determining):**
> Choose between:
> - **Option A (Single Score)**: `rating SMALLINT (1–5)` + `opinion TEXT (20–2000 chars)` — faster to build and simpler form.
> - **Option B (ISO/IEC 25010 Five Dimensions)**: 5 characteristic ratings (`functional_suitability`, `reliability`, `usability`, `security`, `maintainability` each `1–5`, plus derived mean `rating`) + `opinion` — doubles the form inputs to 5 sliders, but produces real ISO 25010 evaluation data.
>
> Everything else below defaults to: same-department faculty + `admin`/`superadmin` eligible; private visibility (`author` + reviewing `faculty` + `admin`/`superadmin`, no public reviewer identities); optional `endorsed` boolean (`rating >= 4`) for institutional department badge.

## Proposed Changes

### Phase 1 — Prerequisite: Fix `createNotifications` Contract
#### [MODIFY] [documentAccessController.js](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/controllers/documentAccessController.js)
- Fix lines 62, 109, and 129 from `createNotifications({ recipientIds: [...], ... })` to `createNotifications([...], { actorId, type, targetId, message })` matching `notificationService.js:38`.
- Add unit test verifying notification persistence on document access request/decision/revocation.

---

### Phase 2 — Database Schema & Model (`066_thesis_reviews.sql`)
#### [NEW] [066_thesis_reviews.sql](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/migrations/066_thesis_reviews.sql)
- Create `public.thesis_reviews` with `UNIQUE (post_id, reviewer_id)`, `rating` (`1..5`), `opinion` (`20..2000` chars), `endorsed` (`BOOLEAN NOT NULL DEFAULT FALSE`), and `updated_at`.
  - If **Option B (ISO/IEC 25010)** is chosen, add the 5 `SMALLINT CHECK (1..5)` dimension columns and compute `rating` as their rounded/numeric mean.
- Enable RLS and add policies for author read, reviewer read/write, and campus `admin`/`superadmin` read.
- Apply `066` directly (without `scripts/migrate.js`, since `public._migrations` is empty) and verify constraints via read-back.

#### [NEW] [thesisReviewModel.js](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/models/thesisReviewModel.js)
- `upsertReview({ postId, reviewerId, rating, opinion, ... })`: upserts on `(post_id, reviewer_id)` and sets `endorsed = rating >= 4`.
- `listReviewsForPost(postId, viewer)`: returns all reviews for `author` / `admin` / `superadmin`, or only own review for `faculty`.
- `getReviewSummary(postId)`: returns `{ mean_rating, count, endorsed }` (no reviewer identities).
- `listReviewQueue({ departmentId, reviewerId, limit, cursor })`: returns unreviewed theses in the faculty member's department.
- `deleteReview(postId, reviewId, actor)`.

---

### Phase 3 — Attachment Read-Path Elevation
#### [MODIFY] [064_document_access.sql](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/migrations/064_document_access.sql) (or included in `066_thesis_reviews.sql`)
- Update `public.can_read_attachment(viewer_id TEXT, target_storage_key TEXT)` to insert the `faculty` branch **after** the `guest` hard-deny and `admin`/`superadmin`/`owner` checks:
  ```sql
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
      AND v.department_id IS NOT NULL
      AND p.author_department_id = v.department_id
  ) THEN TRUE
  ```
- Regression test: verify `guest` is still denied even if `department_id` matches `author_department_id`.

---

### Phase 4 — Backend API & `requireFaculty` Wiring
#### [NEW] [thesisReviewController.js](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/controllers/thesisReviewController.js)
- `GET /api/posts/:id/reviews` (`requireAuth`, `loadProfile`) — `author | reviewer | admin | superadmin`
- `POST /api/posts/:id/reviews` (`requireFaculty`) — same-department check + upsert + notify thesis author via `notificationService.createNotifications([authorId], ...)`
- `DELETE /api/posts/:id/reviews/:rid` (`requireAuth`, `loadProfile`) — `reviewer (own) | admin | superadmin`
- `GET /api/reviews/queue` (`requireFaculty`) — unreviewed theses in caller's department
- `GET /api/posts/:id/reviews/summary` (`requireAuth`, `loadProfile`) — `author` mean + count + `endorsed`

#### [MODIFY] [validation/index.js](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/validation/index.js) & [app.js](file:///c:/Programming%20Projects/third-year/LCCB_connect/backend/app.js)
- Add Zod schema for review submission and mount the new routes.

---

### Phase 5 — Author Panel (`frontend/app/post/[id].tsx`)
- Render a collapsed-by-default **"Faculty Feedback"** card above attachments on thesis posts for the author (and reviewing faculty / admin).
- Expands to list each review (reviewer name, department, rating/dimensions, opinion), or *"No faculty review yet."* when empty.
- Public repository listing shows *"Endorsed by the <Dept> Department"* when `endorsed === true` (no individual reviewer named).

---

### Phase 6 — Faculty Review Form & Queue
#### [NEW] [frontend/src/components/reviews/ThesisReviewModal.tsx](file:///c:/Programming%20Projects/third-year/LCCB_connect/frontend/src/components/reviews/ThesisReviewModal.tsx)
- Rating selector (`1–5` or 5 ISO 25010 sliders) + `opinion` textarea (min 20 chars) + Save/Cancel.
- Entry points: **"Review"** / **"Reviewed — edit"** button on eligible theses in `app/post/[id].tsx`, plus a **Faculty Review Queue** view (`frontend/app/reviews/queue.tsx` or tab).

## Verification Plan

### Automated Tests
- Backend unit/integration tests for `createNotifications` fix, `thesisReviewModel`, `can_read_attachment` (including guest-denial regression), and `requireFaculty` route authorization.
- Frontend typecheck: `cd frontend; npx tsc --noEmit`.

### Manual Verification
1. Sign in as a verified `faculty` user in `SBIT`: confirm an SBIT thesis PDF opens without requesting access, submit a review, and edit it.
2. Sign in as a `faculty` user in another department: confirm `POST /api/posts/:id/reviews` and private PDF access are denied (`403`).
3. Sign in as the thesis author: confirm the **"Faculty Feedback"** card displays the review read-only and notification arrived.
4. Sign in as a `guest`: confirm private thesis attachment access remains denied.
