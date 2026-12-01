# Share & Repost Fix Implementation Plan

## Root Causes Found
1. **Share button in `PostCard.tsx` (`lines 640–653`)**: Clicking **Share** only checks `post.previewUrl || post.preview_metadata?.url` and calls `Linking.openURL(target)`. On normal text/image/discussion posts it does nothing, and it never opens `RepostDialog` or shares/copies the post URL.
2. **`RepostDialog.tsx` (`lines 220–237`)**: Renders `<TouchableOpacity style={styles.overlay}>` directly inside `PostCard`'s outer `<TouchableOpacity>` without a `<Modal>` wrapper. It gets clipped by `PostCard`'s `overflow: "hidden"` and click events bubble to `PostCard`.
3. **Error code contract mismatch (`backend/controllers/postController.js` vs `RepostDialog.tsx`)**:
   - Backend `REPOST_ERRORS` returns `{ error: "..." }` without a `code` field, using codes `ALREADY_REPOSTED`, `BLOCKED`, `REPOSTS_NOT_ALLOWED`, `POST_NOT_FOUND`.
   - `RepostDialog.tsx` checks `e.code` for `DUPLICATE_REPOST`, `ALREADY_BLOCKED`, `POST_DELETED`, `REPOSTS_NOT_ALLOWED` (never matching).
4. **Feed & post-detail feedback**: `handleRepostSuccess` in `PostCard.tsx` should update local repost count / show toast feedback, and `app/post/[id].tsx` + `RepostCard.tsx` should support the same Share/Repost & Undo Repost flow.

## Planned Changes

### 1. Backend Error Contract (`backend/controllers/postController.js`)
- Include `code: error.code` in the JSON error response inside `createRepost` (`res.status(mapped[0]).json({ error: mapped[1], code: error.code })`) so the frontend can reliably branch on `ALREADY_REPOSTED`, `BLOCKED`, `REPOSTS_NOT_ALLOWED`, and `POST_NOT_FOUND`.

### 2. Modal & Share/Repost Flow (`frontend/src/components/RepostDialog.tsx`)
- Wrap the dialog in React Native `<Modal visible={isOpen} transparent animationType="fade" onRequestClose={onClose}>` (or `ui/Modal`) so it renders above the feed on both web and mobile without clipping or click bubbling.
- Add a **"Copy link" / "Share link"** action (using `navigator.clipboard.writeText` on web and `Share.share` on native) alongside **Repost** and **Repost with Caption**.
- Align error handling with backend codes (`ALREADY_REPOSTED`, `BLOCKED`, `REPOSTS_NOT_ALLOWED`, `POST_NOT_FOUND`) and use `useToast` for non-blocking web/mobile feedback.

### 3. Wire Share Button & Count Updates (`frontend/src/components/PostCard.tsx`)
- Replace the `Linking.openURL` stub on the **Share** button (`lines 640–653`) with `handleRepost()` (which checks auth/guest status and opens `RepostDialog`, matching `PostMenu`'s `onRepost`).
- Track `repostCount` locally (`post.repost_count ?? 0`) and increment it + show a success toast in `handleRepostSuccess`, optionally triggering feed refresh when available.

### 4. Post Detail & Repost Card Parity (`frontend/app/post/[id].tsx`, `frontend/src/components/RepostCard.tsx`)
- Ensure `app/post/[id].tsx` Share button opens `RepostDialog` / shares post link cleanly.
- Ensure `RepostCard.tsx` supports **Undo repost** (`undoRepost`) for the reposter and renders `PostImageGallery` / adaptive media cleanly.

## Verification
1. Backend: Run `node --test` on `backend/tests/` repost/post tests (and add a test asserting `code` in `createRepost` error JSON if missing).
2. Frontend: Run `cd frontend; npx tsc --noEmit`.
3. Manual check: Click **Share** on a text/image post on web -> confirm modal opens, **Repost**, **Repost with Caption**, and **Copy link** work, and repost appears in feed.
