# PWA Implementation & LCCB Connect Landing Page

## Goal Description
Ship a complete Progressive Web App (PWA) shell (`manifest.json`, icons, iOS/Android meta tags, lightweight Service Worker, and install prompt helper) alongside a dedicated, responsive **LCCB Connect** landing page for unauthenticated web visitors in a regular browser—while keeping native mobile splash and standalone PWA launches direct.

---

## Architecture & Separation of Concerns
1. **PWA Assets & Static Shell (`frontend/public/`)**:
   - Copy `frontend/assets/apple-touch-icon.png` and `frontend/assets/icon-512.png` into `frontend/public/icons/` (plus `icon-192.png` generated/copied cleanly) so all manifest and Apple touch icon paths resolve as static files.
   - `frontend/public/manifest.json`: `display: "standalone"`, `start_url: "/?source=pwa"`, `scope: "/"`, `theme_color: "#0A1830"`, `background_color: "#0A1830"`, icons (`192x192`, `512x512`).
   - `frontend/public/index.html`: `viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `apple-mobile-web-app-title`, `<link rel="manifest" href="/manifest.json" />`, `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />`, and safe Service Worker registration script.
   - `frontend/public/sw.js`: Network-first for HTML navigation & never caches `/api/*` or Supabase auth URLs; cache-first/stale-while-revalidate for static assets (`/_expo/static/`, `/icons/`, fonts, images).
2. **PWA Client Helper (`frontend/src/lib/pwa.ts`)**:
   - Exposes `isStandalonePwa()`, `isIosSafari()`, `registerServiceWorker()`, and `usePwaInstall()` hook (wraps `beforeinstallprompt` on Chromium + iOS Safari detection).
3. **Landing Page (`frontend/src/components/landing/LandingPage.tsx` + `frontend/app/landing.tsx`)**:
   - Uses `DARK_TOKENS` / `useTheme()` institutional palette (`#0A1830` deep navy, institutional cobalt `#0E3C9C` / `brandBright`, gold accent `#F2B21B`, `logo-seal.png`).
   - Responsive header (LCCB seal + wordmark, **Sign in** & **Create account** actions), Hero section with **Sign in with LCCB / Email**, **Continue as Guest / Explore**, and platform-aware **Install App** CTA (Android/Desktop prompt or iOS "Share → Add to Home Screen" guide).
   - 3-column feature highlights (Campus Feed & Projects, Digital Thesis Repository, Direct Academic Messaging) + Campus Departments & Access Guide + footer.
4. **Routing (`frontend/app/index.tsx` & `frontend/app/_layout.tsx`)**:
   - Allow `"landing"` and `""` (root `index` on web when `!standalone`) as public routes in `RouteGuard` so unauthenticated browser visitors at `/` see the Landing Page instead of being bounced immediately to `/(auth)/login`.
   - When `Platform.OS === "web"`:
     - Authenticated (`session || isGuest`) -> route directly to `/(admin)/` (desktop admin) or `/(tabs)/`.
     - Standalone PWA (`isStandalonePwa()`) and unauthenticated -> route directly to `/(auth)/login`.
     - Regular browser and unauthenticated -> render `<LandingPage />`.
   - When `Platform.OS !== "web"` (native iOS/Android) -> preserve existing institutional `SplashScreen` (1.8s) -> `/(tabs)` or `/(auth)/login`.

---

## Verification Plan
- `npx tsc --noEmit` in `C:\lccb\frontend` (0 errors).
- `npx expo export -p web` (or `npm run build:web` / check `dist/` output) to confirm `manifest.json`, `sw.js`, `icons/`, and `index.html` are emitted cleanly into `dist/`.
