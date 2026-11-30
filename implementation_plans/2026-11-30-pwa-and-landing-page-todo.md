# PWA Implementation & Landing Page — Tasks

- [x] Write implementation plan & task list in `implementation_plans/`
- [x] Add PWA icons (`frontend/public/icons/`), `manifest.json`, `sw.js`, and update `frontend/public/index.html`
- [x] Create `frontend/src/lib/pwa.ts` (`usePwaInstall`, `isStandalonePwa`, `isIosSafari`)
- [x] Build responsive `LandingPage.tsx` (`frontend/src/components/landing/LandingPage.tsx`) + `frontend/app/landing.tsx`
- [x] Wire `frontend/app/index.tsx` and `frontend/app/_layout.tsx` (`RouteGuard`) for web browser vs standalone PWA vs native
- [x] Verify with `npx tsc --noEmit` and `npx expo export -p web`
