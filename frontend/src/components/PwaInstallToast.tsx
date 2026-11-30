import React, { useCallback, useEffect, useRef } from "react";
import { Platform } from "react-native";
import { Download, Smartphone } from "lucide-react-native";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { isAndroidBrowser, usePwaInstall } from "../lib/pwa";

const PWA_TOAST_DURATION_MS = 2000;

/**
 * Pops a 2-second PWA install toast on web browsers (non-standalone):
 * - once when opening/using the web app
 * - again every time the user signs in / re-logs in
 * Tapping the toast always triggers the platform-appropriate install action.
 * Dismissing with 'x' only hides the current toast (never persisted).
 */
export default function PwaInstallToast() {
  const { session, initialized } = useAuth();
  const { showToast, hideToast } = useToast();
  const { colors } = useTheme();
  const { isStandalone, canPromptInstall, showIosGuide, promptInstall } = usePwaInstall();

  const hasPoppedOnLoadRef = useRef(false);
  const prevUserIdRef = useRef<string | null>(null);
  const userId = session?.user?.id ?? null;

  /**
   * Platform-aware install handler used as the toast onPress.
   * - Chromium / Android: fires the native `beforeinstallprompt` dialog.
   * - iOS Safari: opens Apple's official "Add to Home Screen" guide URL in a
   *   new tab (best we can do without the native prompt).
   * - Desktop without prompt: opens Chrome's install docs.
   */
  const handleInstallPress = useCallback(() => {
    hideToast();

    if (canPromptInstall) {
      void promptInstall();
      return;
    }

    if (typeof window === "undefined") return;

    if (showIosGuide) {
      // Deep-link to Apple's how-to for Add to Home Screen
      window.open(
        "https://support.apple.com/guide/iphone/bookmark-favorite-webpages-iph42ab2f3a7/ios#iph4f9a47bbc",
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }

    // Android or desktop — open Chrome install docs as fallback
    window.open(
      "https://support.google.com/chrome/answer/9658361",
      "_blank",
      "noopener,noreferrer"
    );
  }, [canPromptInstall, hideToast, promptInstall, showIosGuide]);

  const popInstallToast = useCallback(() => {
    if (Platform.OS !== "web" || isStandalone) return;

    const android = isAndroidBrowser();
    let message = "Tap to install LCCB Connect on this device.";
    if (canPromptInstall) {
      message = "Tap to install LCCB Connect — instant, no App Store needed.";
    } else if (showIosGuide) {
      message = "Tap to learn how to Add to Home Screen on iOS.";
    } else if (android) {
      message = "Tap to install LCCB Connect via your browser.";
    }

    const Icon = showIosGuide || android ? Smartphone : Download;

    showToast({
      title: "Install LCCB Connect",
      message,
      tone: "info",
      duration: PWA_TOAST_DURATION_MS,
      icon: <Icon size={18} color={colors.info} strokeWidth={2.2} />,
      // Always provide onPress so every platform tapping the toast does something
      onPress: handleInstallPress,
    });
  }, [
    canPromptInstall,
    colors.info,
    handleInstallPress,
    isStandalone,
    showIosGuide,
    showToast,
  ]);

  const popInstallToastRef = useRef(popInstallToast);
  popInstallToastRef.current = popInstallToast;

  useEffect(() => {
    if (Platform.OS !== "web" || !initialized || isStandalone) return;

    const isFreshLogin = userId !== null && prevUserIdRef.current !== userId;
    prevUserIdRef.current = userId;

    if (hasPoppedOnLoadRef.current && !isFreshLogin) return;
    hasPoppedOnLoadRef.current = true;

    // Brief delay lets `beforeinstallprompt` settle on Chromium/Android
    const timer = setTimeout(() => {
      popInstallToastRef.current();
    }, 450);

    return () => clearTimeout(timer);
  }, [initialized, isStandalone, userId]);

  return null;
}
