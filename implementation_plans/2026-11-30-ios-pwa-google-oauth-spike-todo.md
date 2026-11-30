# iOS PWA Google OAuth Spike — Task List

- [ ] Add `frontend/public/manifest.json` and iOS standalone meta tags (`apple-mobile-web-app-capable`, `viewport-fit=cover`) in `frontend/public/index.html`
- [ ] Add temporary OAuth debug readout (`standalone`, `verifiers`, `hash`, `search`, `nativeSession`) to `frontend/app/(auth)/login.tsx`
- [ ] Push to `mark1e3` and allowlist stable branch alias `https://lccb-connect-git-mark1e3-marki19.vercel.app/**` in Supabase Redirect URLs
- [ ] Install on iOS Home Screen while logged out and verify `standalone: true` (no Safari URL bar)
- [ ] Test Google Sign-In in the installed PWA and classify Outcome A, B, or C from the debug readout
- [ ] If Outcome B: switch `flowType` to `'implicit'` in `frontend/src/lib/supabase.ts` and handle `supabase.auth.getSession()` even when `oauth_google_pending` is absent
- [ ] If Outcome C: verify SMTP env vars on Render (`emailService.js`) and add iOS standalone email/password guidance in `login.tsx`
- [ ] Remove temporary debug readout and add "Install first, then sign in inside the app" copy to install instructions / README
