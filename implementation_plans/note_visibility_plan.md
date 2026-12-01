# Profile & Messages Note Visibility + Friends Sync Plan

## Root Causes Found
1. **Friends don't see notes in Messages (`backend/models/friendModel.js:58-66`)**: `listFriends` builds each `peer` JSON object without `note`, so `InboxPane.tsx` evaluates `Boolean(peer.note)` as `false` for friends you haven't messaged yet, while `messageModel.js:81` includes `pr.note` for existing conversations.
2. **Notes have no visibility/audience control (`050_profile_notes.sql`, `userModel.js:237,333`, `messageModel.js:81`)**: `profiles.note` is returned unconditionally to any viewer (including guests and non-friend department-mates in chat).
3. **Duplicated note composer (`NoteBubble.tsx` and `InboxPane.tsx:126-162`)**: Save, delete, validation, and toast logic live in two separate places.

## Scope Decision
- Audience rules apply to **every surface** where notes appear: Profile header, Messages notes row (`listFriends` + conversations), and chat headers (`messageModel`).

## Planned Changes

### 1. Database Migration (`backend/migrations/063_note_visibility.sql`)
- Add `profiles.note_visibility public.content_visibility NOT NULL DEFAULT 'friends'` (reusing the `public | friends | custom | private` enum from `014_content_visibility.sql`).
- Create `public.profile_note_audience (owner_id TEXT, user_id TEXT)` with `ON DELETE CASCADE` FKs and index on `user_id`.
- Create SQL function `public.visible_note(author_id TEXT, viewer_id TEXT) RETURNS TEXT` (revoking `EXECUTE` from `anon, authenticated`) implementing the single visibility rule:
  - `viewer_id = author_id` -> visible
  - `note_visibility = 'public'` -> visible
  - `note_visibility = 'friends'` -> `viewer_id IS NOT NULL AND public.is_friend(author_id, viewer_id)`
  - `note_visibility = 'custom'` -> `viewer_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.profile_note_audience ...)`
  - `note_visibility = 'private'` -> author only

### 2. Backend Read & Write Paths
- **`backend/models/friendModel.js` (`listFriends`)**: Include `'note', public.visible_note(pr.id, $1)` in `peer` JSON.
- **`backend/models/messageModel.js` (`CONVERSATION_SELECT`)**: Replace `'note', pr.note` with `'note', public.visible_note(pr.id, $1)`.
- **`backend/models/userModel.js` (`getPublicProfile`, `PROFILE_SELECT`, `updateNote`)**:
  - Return `public.visible_note(p.id, $2) AS note` (and gate `note_updated_at` on `visible_note(...) IS NOT NULL`).
  - Include `note_visibility` on self profile reads.
  - Update `updateNote(userId, note, visibility, audience)` in a transaction to persist `note_visibility` and replace `profile_note_audience` (filtering to accepted friends).
- **`backend/validation/index.js` & `backend/controllers/userController.js`**:
  - Extend `noteSchema` to accept optional `visibility` (`public | friends | custom | private`) and `audience: string[]`.
  - Forward `visibility` and `audience` from `PUT /api/users/me/note`.

### 3. Shared Frontend `NoteComposer` & Surfaces
- **`frontend/src/lib/api.ts` & `frontend/src/types.ts`**:
  - Add `note_visibility?: ContentVisibility` and `note_audience?: string[]` to `Profile`.
  - Extend `updateNote(note, visibility?, audience?)`.
- **`frontend/src/components/profile/NoteComposer.tsx` (new shared component)**:
  - Consolidate note input (60 chars), delete action, toast feedback, and audience picker (`Public`, `Friends`, `Custom`, `Private` + friend selector) into one component.
- **Refactor `NoteBubble.tsx` & `InboxPane.tsx`**:
  - Replace duplicated modal/save/delete logic in both files with `<NoteComposer />`.

## Verification
1. Apply migration `063_note_visibility.sql` (or verify via `migrations.test.js`).
2. Add backend tests verifying `visible_note` across `public`, `friends`, `custom`, `private`, and guest (`null`) callers, plus `listFriends` returning visible friend notes.
3. Run `cd frontend && npx tsc --noEmit`.
4. Manual check: set a note to `Friends` -> verify accepted friend sees it in Messages notes row & profile, while non-friend/guest does not.
