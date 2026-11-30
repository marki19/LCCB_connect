import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

/**
 * Returns true when running inside an installed standalone PWA window
 * (iOS Home Screen `navigator.standalone` or CSS `display-mode: standalone`).
 */
export function isStandalonePwa(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(display-mode: standalone)").matches;
  }
  return false;
}

/**
 * Returns true for Safari on iOS/iPadOS (where `beforeinstallprompt` is unsupported
 * and users install via Share -> Add to Home Screen).
 */
export function isIosSafari(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  // Exclude Chrome/Firefox/Edge on iOS since they cannot Add to Home Screen as standalone on older iOS
  return !/crios|fxios|edgios|opios/i.test(ua);
}

/**
 * Returns true for browsers running on Android.
 */
export function isAndroidBrowser(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  return /android/i.test(window.navigator.userAgent || "");
}

/**
 * Registers `/sw.js` on web in secure contexts (HTTPS or localhost).
 */
export function registerServiceWorker(): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  if (!("serviceWorker" in window.navigator)) return;
  const isLocalhost =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  if (window.location.protocol !== "https:" && !isLocalhost) return;

  window.navigator.serviceWorker.register("/sw.js").catch(() => {
    // Non-fatal: app functions normally without offline SW caching
  });
}

export interface PwaInstallState {
  isStandalone: boolean;
  canPromptInstall: boolean;
  showIosGuide: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

/**
 * Tracks browser PWA installability (`beforeinstallprompt`) and iOS Safari
 * Home Screen install guidance.
 */
export function usePwaInstall(): PwaInstallState {
  const [standalone, setStandalone] = useState<boolean>(() => isStandalonePwa());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuide, setIosGuide] = useState<boolean>(false);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;

    const currentStandalone = isStandalonePwa();
    setStandalone(currentStandalone);
    setIosGuide(!currentStandalone && isIosSafari());

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setStandalone(true);
      setIosGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!deferredPrompt) return "unavailable";
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return choice.outcome;
    } catch {
      return "unavailable";
    }
  }, [deferredPrompt]);

  return {
    isStandalone: standalone,
    canPromptInstall: !standalone && deferredPrompt !== null,
    showIosGuide: !standalone && iosGuide,
    promptInstall,
  };
}
