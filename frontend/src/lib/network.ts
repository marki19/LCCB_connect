import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

const PROBE_TIMEOUT_MS = 3500;
const FALLBACK_PROBE_URL = "https://clients3.google.com/generate_204";

function getProbeUrl(): string {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    // Strip trailing /api or / so we hit a fast lightweight endpoint if available,
    // falling back to base URL.
    return apiUrl.replace(/\/+$/, "");
  }
  return FALLBACK_PROBE_URL;
}

/**
 * Probes network reachability without requiring a native NetInfo module.
 * Returns true when a connection is reachable, false when offline/timed out.
 */
export async function checkInternetReachability(): Promise<boolean> {
  if (Platform.OS === "web") {
    // Browser fetch to cross-origin endpoints without CORS headers throws TypeError
    // even when online. Trust the browser's native online/offline state on web.
    return typeof navigator === "undefined" ? true : navigator.onLine !== false;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    // Any HTTP response (even 404/401) proves the network path is up.
    // Network errors (offline, DNS failure, timeout) throw TypeError/AbortError.
    await fetch(getProbeUrl(), {
      method: "HEAD",
      cache: "no-store",
      signal: controller.signal,
    });
    return true;
  } catch {
    // If primary API probe failed (e.g. local API down), verify general internet
    // before declaring the device offline.
    const primaryUrl = getProbeUrl();
    if (primaryUrl !== FALLBACK_PROBE_URL) {
      const fallbackController = new AbortController();
      const fallbackTimeout = setTimeout(() => fallbackController.abort(), PROBE_TIMEOUT_MS);
      try {
        await fetch(FALLBACK_PROBE_URL, {
          method: "HEAD",
          cache: "no-store",
          signal: fallbackController.signal,
        });
        return true;
      } catch {
        return false;
      } finally {
        clearTimeout(fallbackTimeout);
      }
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export function useNetworkStatus() {
  const [isOffline, setIsOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const mountedRef = useRef(true);

  const checkNow = useCallback(async () => {
    if (mountedRef.current) setChecking(true);
    const reachable = await checkInternetReachability();
    if (mountedRef.current) {
      setIsOffline(!reachable);
      setChecking(false);
    }
    return reachable;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void checkNow();

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void checkNow();
      }
    });

    if (Platform.OS === "web" && typeof window !== "undefined") {
      const handleOnline = () => {
        void checkNow();
      };
      const handleOffline = () => {
        if (mountedRef.current) setIsOffline(true);
      };
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      return () => {
        mountedRef.current = false;
        sub.remove();
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }

    return () => {
      mountedRef.current = false;
      sub.remove();
    };
  }, [checkNow]);

  return { isOffline, checking, retry: checkNow };
}
