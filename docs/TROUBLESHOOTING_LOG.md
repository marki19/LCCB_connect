# LCCB Connect — Troubleshooting & Incident Log

Recorded from debugging and deployment fixes on branch `mark1e3` (2026-11-29).

---

## 1. `401 Invalid or expired token` on Mobile Startup

- **Symptom:** Metro logged `Profile fetch failed (401): Invalid or expired token` and `Failed to load notifications: [ApiError: Invalid or expired token]` on app launch.
- **Root Cause:** Stale/expired session tokens remained in local storage when refresh failed, causing repeated unauthorized requests on boot.
- **Fix (`6c0a1a5`):** Cleared expired `401` sessions cleanly in `frontend/src/lib/api.ts` and `frontend/src/contexts/AuthContext.tsx`.

---

## 2. `429 Too many requests, please try again later.` on App Boot / Reload

- **Symptom:** Concurrent startup requests (`Profile fetch failed (429)`, `Failed to load notifications`, `Failed to load peers` — firing twice) triggered red LogBox error banners.
- **Root Cause:**
  1. `AuthContext.fetchProfile` had no in-flight deduplication when `getSession()` and `subscribe()` fired close together.
  2. `AuthContext.tsx` treated `429` as a permanent `4xx` error (`console.error`) instead of a transient rate limit.
  3. `frontend/src/lib/api.ts` had no retry/backoff for `429` responses.
  4. `backend/app.js` defaulted production `API_RATE_LIMIT` to `120` requests/minute per IP.
- **Fix (`4fcf0b4`):**
  - `frontend/src/lib/api.ts`: Added up to 2 automatic retries with `Retry-After` / exponential backoff + jitter for idempotent `GET`/`HEAD` requests on `429`.
  - `frontend/src/contexts/AuthContext.tsx`: Added `inFlightProfileRef` deduplication per `userId` and downgraded `429` logging to `console.warn`.
  - `frontend/src/contexts/NotificationsContext.tsx`, `frontend/app/(tabs)/index.tsx`, `frontend/src/components/DesktopLayout.tsx`: Logged `429` with `console.warn` instead of `console.error`.
  - `backend/app.js`: Increased default production `API_RATE_LIMIT` from `120` to `300` req/min.

---

## 3. Vercel Re-Import & `404 DEPLOYMENT_NOT_FOUND` on Old Domain

- **Symptom:** After deleting and re-importing the Vercel project, Google OAuth redirected to `https://lccb-connect-marki19s-projects.vercel.app/#access_token=...` with `404 DEPLOYMENT_NOT_FOUND`.
- **Root Cause:** Supabase **Site URL** and **Redirect URLs** still pointed to the deleted Vercel domain (`lccb-connect-marki19s-projects.vercel.app`), so Supabase fell back to the old URL when the new/preview URL was not allowlisted.
- **Fix (Vercel + Supabase Dashboard):**
  - Vercel project settings: Root Directory `frontend`, Framework Preset `Other`, Build Command `expo export -p web`, Output Directory `dist`, and `EXPO_PUBLIC_*` env vars (`EXPO_PUBLIC_API_URL=https://lccb-connect.onrender.com/api`).
  - Supabase **Authentication → URL Configuration**: Set **Site URL** to `https://lccb-connect.vercel.app` and added `https://lccb-connect.vercel.app/**` and `https://lccb-connect-*.vercel.app/**` to **Redirect URLs**.

---

## 4. Vercel `404 NOT_FOUND` on Google Auth Redirect (`/(auth)/login` and `/login`)

- **Symptom:** Google Sign-In redirected to `https://lccb-connect.vercel.app/(auth)/login` and later `/login`, returning `404 NOT_FOUND` from Vercel even though `/` returned `200 OK`.
- **Root Cause:**
  1. `frontend/app/(auth)/login.tsx` used `${window.location.origin}/(auth)/login` as `redirectTo`, but Expo Router strips `(auth)` group folders from web URLs (the public route is `/login`).
  2. `expo export -p web` (`web.output: "single"` in `frontend/app.json`) exports a single `dist/index.html` SPA without `/login.html`.
  3. `frontend/vercel.json` had a complex negative-lookahead regex and `"cleanUrls": true` alongside `"destination": "/index.html"`, causing Vercel's edge router to return `404` for `/login`.
- **Fix (`506107c`, `93a3849`, `1785641`):**
  - `frontend/app/(auth)/login.tsx`: Changed `redirectUri` from `/(auth)/login` to `/login`.
  - `frontend/vercel.json`: Simplified `rewrites` to `[{ "source": "/(.*)", "destination": "/index.html" }]` and removed `"cleanUrls": true`.

---

## 5. OAuth `#access_token=...` Exposed in Browser URL

- **Symptom:** Redirect URL from Supabase contained `#access_token=...&provider_token=...&refresh_token=...` in the hash fragment.
- **Root Cause:** `frontend/src/lib/supabase.ts` used Supabase's default implicit OAuth flow on web.
- **Fix (`1785641`):** Enabled `flowType: 'pkce'` on web in `frontend/src/lib/supabase.ts` so Supabase returns a short one-time `?code=...` parameter instead of tokens in the URL hash.

---

## 6. Merge Conflicts from `origin/wonderLian` (`b32c879`)

- **Symptom:** Merging `origin/wonderLian` into `mark1e3` produced conflicts in `roles.ts`, `HomeHeader.tsx`, `_layout.tsx`, and `(admin)/_layout.tsx`.
- **Fix (`201f388`):**
  - `frontend/src/lib/roles.ts`: Preserved both `SCHOOL_EMAIL_DOMAINS`/`isSchoolEmail` and `canManageAnnouncements`.
  - `frontend/src/components/HomeHeader.tsx`: Preserved `topInset` safe-area calculation alongside `canOpenAdminPanel` and header action buttons.
  - `frontend/app/_layout.tsx` & `frontend/app/(admin)/_layout.tsx`: Used `panelUser`/`canSeePanel` role-scoped mobile layout so department admins can access announcements and verification on mobile without duplicate code.
