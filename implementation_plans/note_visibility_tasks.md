# Note Visibility & Friends Sync Task List

- [x] Add `backend/migrations/063_note_visibility.sql` (`note_visibility`, `profile_note_audience`, `visible_note()`)
- [x] Update `friendModel.js`, `messageModel.js`, and `userModel.js` to read notes through `visible_note()`
- [x] Update `noteSchema`, `userController.js`, and `userModel.updateNote` to persist `visibility` and `audience`
- [x] Create shared `frontend/src/components/profile/NoteComposer.tsx` with audience picker
- [x] Refactor `NoteBubble.tsx` and `InboxPane.tsx` to use `NoteComposer`
- [x] Run backend tests and `frontend` `npx tsc --noEmit`
