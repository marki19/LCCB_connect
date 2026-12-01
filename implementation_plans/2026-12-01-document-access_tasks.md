# Document Preview & Gated Access Task List

- [x] Add `backend/migrations/064_document_access.sql` (`preview_keys`, `document_access_requests`, `document_grants`, `can_read_attachment()`)
- [x] Install `pdfjs-dist` + `@napi-rs/canvas` and build `backend/services/pdfPreviewService.js` + `previews` category in `filePolicy.js`
- [x] Update `backend/routes/fileRouter.js` upload preview generation and grant-checked full-PDF serving + open counting
- [x] Build `backend/models/documentAccessModel.js`, `documentAccessController.js`, `documentAccessRouter.js`, and `backfillPdfPreviews.js`
- [x] Build `InlineDocumentViewer.tsx` (feed Page 1 preview card + inline expanded PDF/blurred viewer) and upgrade `AttachmentStrip.tsx` / `PostCard.tsx` / `app/post/[id].tsx` / `FilePreviewModal.tsx`
- [x] Add `DocumentAccessManagerModal.tsx` (uploader approve/decline/revoke)
- [x] Run backend tests, backfill existing PDFs, and verify `npx tsc --noEmit`
