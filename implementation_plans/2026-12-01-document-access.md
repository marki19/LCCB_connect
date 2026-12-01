# Document Preview & Gated Access Implementation Plan

## Goal Description
Replace the broken `404` PDF iframe preview for non-owners with a two-tier document access architecture:
1. **Safe public thumbnails (`previews/`)**: Server-side rasterized WebP previews generated at upload (and backfilled for existing PDFs). Page 1 is a low-DPI readable thumbnail; pages 2+ (up to a capped preview page count) have **server-baked blur** so no sharp full-document bytes ever reach unapproved clients.
2. **Bounded, revocable access grants**: Classmates and researchers (never `guest` accounts) can request full access to a private thesis/document. **Only the uploader** can approve (defaulting to `7 days` + `3 opens`, adjustable at approval time) or revoke access anytime. Full PDF reads are gated by a single SQL rule `can_read_attachment(viewer, attachment_id)`.

> [!IMPORTANT]
> **Security boundary**: Once an approved user loads the full PDF in a browser, the bytes reside on their machine (`Ctrl+S`, Network tab, print dialog remain possible). What this design guarantees is **no full-PDF download path without an active, uploader-approved grant**, and every granted view is **bounded, expiring, revocable, and attributable**.

## Locked Design Decisions
1. **Preview generation**: **Server-side** (`pdfjs-dist` + `@napi-rs/canvas` in `backend/`) rendered on PDF upload + a one-time backfill script for existing PDFs.
2. **Grant defaults**: **7 days + 3 opens** (owner-adjustable when approving, revocable anytime).
3. **Who approves**: **Uploader only** (no admin/faculty approval bypass).
4. **Guests**: **Hard-denied** (`role = 'guest'` never satisfies `can_read_attachment`, even if an owner tries to approve).

---

## Architecture Overview

```mermaid
flowchart LR
  U[Uploader] -->|Uploads PDF| API[POST /api/files/upload]
  API -->|Full PDF| Priv[Private Bucket: theses/ or documents/]
  API -->|Async/Sync Rasterize| Rend[pdfPreviewService: pdfjs-dist + @napi-rs/canvas]
  Rend -->|Page 1 sharp thumb + Pages 2-3 server-blurred| Pub[Public Bucket: previews/]

  V[Authenticated Viewer] -->|Opens attachment| Modal[FilePreviewModal]
  Modal -->|No grant| Pub
  Modal -->|Requests access| Req[POST /api/document-access/requests]
  Req -->|Notifies| U
  U -->|Approves 7d / 3 opens| Grant[document_grants]
  Modal -->|Has live grant| Full[GET /api/files/theses/:file]
  Full -->|Checks SQL| Fn[can_read_attachment & consume_document_open]
  Fn -->|Allowed| Priv
```

---

## Proposed Changes

### 1. Database Schema (`backend/migrations/064_document_access.sql`) [NEW]
- **`post_attachments` preview metadata**:
  - `preview_keys JSONB NOT NULL DEFAULT '[]'::jsonb` (ordered list of `previews/<hash>-p1.webp`, `previews/<hash>-p2.webp`, …)
  - `page_count INTEGER`
- **`document_access_requests`**:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE`
  - `attachment_id UUID REFERENCES public.post_attachments(id) ON DELETE CASCADE`
  - `requester_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `reason TEXT NOT NULL` (3–500 chars)
  - `status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','revoked'))`
  - `submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `decided_at TIMESTAMPTZ`
  - `decided_by TEXT REFERENCES public.profiles(id)`
  - `decision_note TEXT`
  - Partial unique index on `(post_id, requester_id) WHERE status = 'pending'` so duplicate pending requests are prevented.
- **`document_grants`**:
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `request_id UUID REFERENCES public.document_access_requests(id) ON DELETE SET NULL`
  - `post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE`
  - `user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
  - `granted_by TEXT NOT NULL REFERENCES public.profiles(id)`
  - `max_opens INTEGER NOT NULL DEFAULT 3 CHECK (max_opens >= 1 AND max_opens <= 100)`
  - `opens_used INTEGER NOT NULL DEFAULT 0`
  - `expires_at TIMESTAMPTZ NOT NULL`
  - `revoked_at TIMESTAMPTZ`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Single SQL rule**: `public.can_read_attachment(viewer_id TEXT, target_storage_key TEXT) RETURNS BOOLEAN`:
  - Returns `FALSE` if `viewer_id IS NULL` or viewer's `role = 'guest'`.
  - Returns `TRUE` if viewer is `posts.author_id` (uploader) or `admin`/`superadmin` (read-only moderation parity).
  - Returns `TRUE` if an active `document_grants` row exists for `(post_id, viewer_id)` with `revoked_at IS NULL AND expires_at > now() AND opens_used < max_opens`.
  - Revoke `EXECUTE` from `PUBLIC`, `anon`, `authenticated`.
- Enable RLS on both new tables (Express connects as table owner).

---

### 2. Backend Preview Rasterizer & Storage Policy
#### [MODIFY] `backend/package.json`
- Add `pdfjs-dist` and `@napi-rs/canvas` (verify Render Linux x64 compatibility).

#### [MODIFY] `backend/services/filePolicy.js`
- Add `"previews"` to `CATEGORIES` and `PUBLIC_CATEGORIES` (`["avatars", "posts", "videos", "covers", "previews"]`) with `.webp` / `image/webp` rules.

#### [NEW] `backend/services/pdfPreviewService.js`
- Renders up to 3 pages of a PDF buffer at thumbnail scale (~90 DPI, max width `720px`):
  - **Page 1**: Crisp low-DPI WebP (`previews/<sha256>-p1.webp`).
  - **Pages 2–3**: Downsampled + server-side Gaussian/box blur applied directly to canvas pixels before WebP encoding (`previews/<sha256>-p2.webp`, `p3.webp`), so sharp text cannot be recovered by removing CSS.
- Returns `{ previewKeys, pageCount }`.

#### [NEW] `backend/scripts/backfillPdfPreviews.js`
- Idempotent CLI script (`node scripts/backfillPdfPreviews.js`) that finds existing PDF rows in `post_attachments` where `preview_keys = '[]'::jsonb`, downloads bytes from `objectStorage`, runs `pdfPreviewService`, uploads `previews/*`, and updates `post_attachments`.

#### [MODIFY] `backend/routes/fileRouter.js`
- In `POST /upload` (when category is `theses` or PDF in `documents`): generate and upload `previews/*` and return `preview_keys` + `page_count` alongside `key`.
- In `GET /:category/:filename` for `theses` (and post-attached `documents`):
  - Replace owner-only check with `public.can_read_attachment($1, $2)`.
  - For non-owner granted readers, atomically increment `opens_used = opens_used + 1` on the active grant (skipping duplicate increments from browser PDF range-requests within a short 30s window via `last_opened_at` or session/etag guard so 1 view = 1 open!).

---

### 3. Backend Access Request & Grant API
#### [NEW] `backend/models/documentAccessModel.js`
- `createRequest(postId, requesterId, reason)` (rejects guests, self-requests, non-visible posts, and duplicate pending requests)
- `listIncomingRequests(ownerId, status?)` (only where `posts.author_id = ownerId`)
- `listOutgoingRequests(requesterId)`
- `decideRequest(requestId, ownerId, { decision: 'approved' | 'declined', maxOpens = 3, expiresInDays = 7, note })` — strictly verifies `posts.author_id === ownerId` (uploader-only!)
- `revokeGrant(grantId, ownerId)` — strictly verifies `posts.author_id === ownerId`, sets `revoked_at = now()` and marks request `revoked`
- `getViewerAccessState(postId, viewerId)` — returns `{ canReadFull, isOwner, grant, pendingRequest, previewKeys, pageCount }`

#### [NEW] `backend/controllers/documentAccessController.js` & `backend/routes/documentAccessRouter.js`
Mount at `/api/document-access`:
1. `GET /api/document-access/posts/:postId/status` — viewer's access state + preview keys
2. `POST /api/document-access/posts/:postId/requests` — submit access request (non-guest, `validate(requestBodySchema)`)
3. `GET /api/document-access/requests/incoming` — uploader's pending/decided requests & active grants
4. `GET /api/document-access/requests/outgoing` — requester's own requests/grants
5. `POST /api/document-access/requests/:id/decision` — uploader approves (with `max_opens`, `expires_in_days`) or declines
6. `POST /api/document-access/grants/:id/revoke` — uploader revokes an active grant anytime

- Emit in-app notifications via `notificationService` on new request (to uploader) and approval/decline/revocation (to requester), plus audit log entries via `auditService`.

---

### 4. Frontend Previewer, Inline Post Card Preview, Expanded Post Viewer & Owner Manager
#### [NEW] `frontend/src/lib/documentAccess.ts`
- Typed API client wrappers for the 6 `/document-access` endpoints.

#### [NEW] `frontend/src/components/files/InlineDocumentViewer.tsx`
- Reusable embedded viewer shared by `PostCard` (feed card preview), `app/post/[id].tsx` (expanded post container), and `FilePreviewModal.tsx`:
  - **Feed card mode (`compact` inside `PostCard.tsx` / `AttachmentStrip.tsx`)**:
    - Instead of a plain `COPY.docx 2.8 MB` chip, renders a **visual document preview card** inside the post container:
      - **PDFs**: displays the **Page 1 thumbnail** (`previews/...-p1.webp`) with a subtle bottom gradient, page count badge (e.g., `12 pages`), and access badge (`Preview only` / `Full access`).
      - **Office docs (`.docx`, `.pptx`, `.doc`, `.ppt`)**: displays a rich **Document Cover Card** with format badge, size, and preview/request action.
  - **Expanded post mode (`expanded` inside `app/post/[id].tsx` or when expanded inline)**:
    - Maintains an **embedded PDF / preview viewer directly inside the post container** (no forced modal redirect):
      - **Owner or approved grant**: embeds the live PDF viewer (`iframe` on web, `WebView` on native) right inside the post container with remaining opens/expiry banner + `"Fullscreen"` button.
      - **Unapproved viewer**: renders the **Preview Gallery** (sharp Page 1 + server-blurred Pages 2–3) inline inside the post container with **"Request Full Access"** button.

#### [MODIFY] `frontend/src/components/AttachmentStrip.tsx` & `frontend/src/components/PostCard.tsx`
- Upgrade `AttachmentStrip` to render `<InlineDocumentViewer mode="card" />` for PDF/document attachments instead of plain file chips, passing `postId`, `isOwner`, and `preview_keys` / `page_count`.

#### [MODIFY] `frontend/app/post/[id].tsx`
- Render `<InlineDocumentViewer mode="expanded" />` directly inside the expanded post container so PDFs stay viewable inline on the post detail screen, alongside an **"Manage Access"** button for the uploader (`DocumentAccessManagerModal`).

#### [MODIFY] `frontend/src/components/files/FilePreviewModal.tsx`
- Reuse `<InlineDocumentViewer mode="fullscreen" />` so modal/fullscreen previews share the exact same grant check, blurred preview gallery, and request-access flow.

#### [NEW] `frontend/src/components/files/DocumentAccessManagerModal.tsx`
- Uploader-only management sheet/modal (accessible from the thesis/post detail page & profile repository view):
  - **Pending Requests**: requester name, department, reason, adjustable `Days` (default `7`) and `Max Opens` (default `3`), **Approve** / **Decline** buttons.
  - **Active Grants**: viewer name, opens used (`1 / 3`), expiry date, **Revoke Access** button.

---

## Verification Plan

### Automated Tests
1. Backend unit & integration tests (`backend/tests/documentAccess.test.js` + `filePolicy.test.js`):
   - `can_read_attachment` denies `guest`, strangers, expired grants, exhausted (`opens_used >= max_opens`) grants, and revoked grants; allows uploader and active grants.
   - Only `posts.author_id` can approve, decline, or revoke (non-owner and non-uploader admins get `403`).
   - `pdfPreviewService` generates sharp page 1 and blurred page 2 WebP buffers from a test PDF.
2. Frontend typecheck: `cd frontend && npx tsc --noEmit`.

### Manual Verification
1. Run backfill script `node backend/scripts/backfillPdfPreviews.js` for existing PDFs.
2. As a classmate, open a thesis attachment -> see page 1 thumbnail + blurred pages 2–3 -> submit **Request Full Access**.
3. As the uploader, open **Manage Access** -> approve with default `7 days` / `3 opens`.
4. As the classmate, reopen the attachment -> full PDF loads and `opens_used` increments (`1 / 3`).
5. As the uploader, click **Revoke** -> classmate immediately loses full access on next open.
