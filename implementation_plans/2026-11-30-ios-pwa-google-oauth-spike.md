# iOS PWA Google OAuth Spike & Mitigation Plan

## Goal Description
Verify on a real iOS device how an installed (Home Screen) web app behaves during Google OAuth with Supabase, distinguish between **F1** (out-of-scope navigation opening an in-app browser sheet) and **F2** (missing PKCE `code_verifier` in isolated `localStorage`), and execute the minimal fix based on the observed outcome.

---

## Verified Codebase Facts & Prerequisites
- **Token & verifier storage (`localStorage` on web):**
  - Native app session (`lccb_auth_session`): `frontend/src/lib/session.ts` (`writeToPlatformStorage` -> `window.localStorage.setItem`).
  - Supabase session & PKCE `code_verifier`: `frontend/src/lib/supabase.ts` (`flowType: 'pkce'` on web) -> `frontend/src/lib/secureStorage.ts` -> `@react-native-async-storage/async-storage` -> `window.localStorage`.
- **OAuth return behavior (`frontend/app/(auth)/login.tsx`):**
  - `login.tsx:150-187` polls `supabase.auth.getSession()` for up to 5 seconds when `?code=` or `oauth_google_pending` is present.
  - If `accessToken` stays `null` after 5 seconds, `login.tsx:225-232` clears `isOAuthReturning(false)` and shows `"Google sign-in was cancelled or failed. Please try again."` (not an infinite spinner).
  - `login.tsx:151` already supports reading `#access_token=...` from the URL hash if `flowType` is switched to `'implicit'`.
- **Why PWA manifest + meta tags MUST ship before the spike:**
  - `frontend/public/` currently has no `manifest.json` and `index.html` lacks `apple-mobile-web-app-capable` / `viewport-fit=cover`. On iOS < 26, "Add to Home Screen" creates a Safari bookmark (with URL bar) instead of a standalone PWA, producing a false Outcome A.

---

## Decision Matrix (Measured via Temporary Debug Readout)

Capture a temporary readout at the top of `handleOAuthReturn` in `login.tsx` (before `replaceState` strips the URL) and render it on screen during the spike (remove before final commit):
- `standalone`: `(navigator as any).standalone ?? matchMedia("(display-mode: standalone)").matches`
- `verifiers`: `Object.keys(localStorage).filter(k => k.includes("code-verifier")).length`
- `hash` / `search`: first 60 chars of `location.hash` and `location.search`
- `nativeSession`: `!!localStorage.getItem("lccb_auth_session")`

| `standalone` | `verifiers` | `hash` / `search` | Classification & Action |
|---|---|---|---|
| `false` | any | any | **Invalid test** — launched in Safari, not standalone PWA. |
| `true` | `>0` | `#access_token` / `?code=` | **Outcome A** (or exchange bug if login fails) — ship as-is + install-first copy. |
| `true` | `0` | empty / `?code=` | **Outcome B (F2 — missing verifier)** — switch `flowType` to `'implicit'` on web and remove `oauth_google_pending` early-return guard when `supabase.auth.getSession()` has a session. |
| `true` | `0` | empty, `nativeSession: false` (and Safari is signed in) | **Outcome C (F1 — isolated container)** — use email/password in the standalone iOS app + verify Render SMTP env vars for password reset/setup. |

---

## Proposed Changes (Phased)

### Phase 1 — Ship PWA Shell Before Testing
1. Add `frontend/public/manifest.json` (`display: "standalone"`, icons, `start_url: "/"`).
2. Add `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-touch-icon`, and `viewport-fit=cover` to `frontend/public/index.html`.
3. Add temporary OAuth debug readout to `frontend/app/(auth)/login.tsx` (only for the spike).
4. Allowlist the stable branch alias `https://lccb-connect-git-mark1e3-marki19.vercel.app/**` in **Supabase → Authentication → URL Configuration → Redirect URLs**.

### Phase 2 — Conditional Mitigation (After Spike)
- **If Outcome B:**
  - `frontend/src/lib/supabase.ts`: switch web `flowType` from `'pkce'` to `'implicit'`.
  - `frontend/app/(auth)/login.tsx`: run `handleOAuthReturn` whenever `supabase.auth.getSession()` returns a session (even if `sessionStorage.oauth_google_pending` was lost if iOS killed the PWA during the OAuth hop).
- **If Outcome C:**
  - Verify `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` are configured in **Render Dashboard** (`backend/services/emailService.js` throws 500 in production if missing), so Google-only users can set a password via forgot-password.
  - Add one-line iOS standalone guidance under **Continue with Google** in `login.tsx`.
- **All Outcomes:**
  - Remove temporary debug readout from `login.tsx`.
  - Add **"Install first, then sign in inside the app"** copy to install docs / README.

---

## Verification Plan

### Manual iOS Device Spike (10 min, no Mac required)
1. Open `https://lccb-connect-git-mark1e3-marki19.vercel.app` in **iOS Safari** while **logged out** → tap **Share → Add to Home Screen**.
2. Launch from Home Screen → confirm **no browser address bar** and `standalone: true` in the debug readout.
3. Tap **Continue with Google** and complete sign-in.
4. Record `standalone`, `verifiers`, `hash`/`search`, `nativeSession`, and whether opening Safari afterward shows you signed in there.
