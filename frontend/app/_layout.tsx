import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { Platform, useWindowDimensions , LogBox } from "react-native";
import { enableFreeze } from "react-native-screens";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/contexts/AuthContext";
import { NotificationsProvider } from "../src/contexts/NotificationsContext";
import { PresenceProvider } from "../src/contexts/PresenceContext";
import { ThemeProvider, useTheme } from "../src/contexts/ThemeContext";
import ThemeTransition from "../src/components/ThemeTransition";
import { FloatingChatProvider } from "../src/contexts/FloatingChatContext";
import { SettingsSidebarProvider } from "../src/contexts/SettingsSidebarContext";
import { FeedFilterProvider } from "../src/contexts/FeedFilterContext";
import { ToastProvider } from "../src/contexts/ToastContext";
import PwaInstallToast from "../src/components/PwaInstallToast";
import { OfflineGate } from "../src/components/ui/OfflineScreen";
import SettingsSidebar from "../src/components/SettingsSidebar";
import {
  canAccessAdminPanel,
  isAdminRole,
  isModeratorRole,
  isSuspendedProfile,
} from "../src/lib/roles";
import {
  isAdminAppPreview,
  setAdminAppPreview,
} from "../src/lib/panelMode";
import { isStandalonePwa, registerServiceWorker } from "../src/lib/pwa";
import {
  observeNotificationTaps,
  observeTokenRefresh,
  registerForPush,
} from "../src/lib/push";
import { configureReanimatedLogger, ReanimatedLogLevel } from "react-native-reanimated";
import { Image as ExpoImage } from "expo-image";
import "../global.css";

// Cap iOS image disk cache at 200 MB (Android Glide caps at 250 MB automatically)
if (Platform.OS === "ios") {
  ExpoImage.configureCache({ maxDiskSize: 200 * 1024 * 1024 });
}



// Disable strict Reanimated warnings for layout animations
configureReanimatedLogger({
  level: ReanimatedLogLevel.error,
  strict: false,
});
// Freeze inactive tab/stack screens so background routes don't burn JS thread on Android
enableFreeze(true);

// Filter deprecation warnings before LogBox
const _origWarn = console.warn;
console.warn = (...args: any[]) => {
  if (
    typeof args[0] === "string" &&
    (args[0].includes("ImageBackground is deprecated") ||
      args[0].includes("SafeAreaView has been deprecated"))
  ) {
    return;
  }
  _origWarn(...args);
};

LogBox.ignoreLogs([
  "Response.blob() is using React Native's Blob",
  "The action 'GO_BACK' was not handled by any navigator",
  "ImageBackground is deprecated and will be removed in a future release",
  "SafeAreaView has been deprecated",
]);

function RouteGuard() {
  const { session, profile, profileStatus, initialized, isGuest } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 768;

  const userId = session?.user?.id ?? null;

  // Push registration (§10). Runs once the session exists; guests never register.
  useEffect(() => {
    if (!userId || isGuest) return;
    void registerForPush();
    const offTokenRefresh = observeTokenRefresh();
    return () => offTokenRefresh();
  }, [userId, isGuest]);

  // Deep-link a tapped push or local notification to its destination.
  useEffect(() => {
    if (!initialized || !userId || isGuest) return;
    const offTap = observeNotificationTaps((payload) => {
      if (typeof payload === "string") {
        router.push(`/messages/${payload}`);
      } else if (payload?.conversationId) {
        router.push(`/messages/${payload.conversationId}`);
      } else if (payload?.type === "announcement" && payload?.targetId) {
        router.push(`/post/${payload.targetId}`);
      } else if (payload?.type === "friend_request" || payload?.type === "friend_accepted") {
        router.push("/friends");
      } else {
        router.push("/(tabs)/notifications");
      }
    });
    return () => offTap();
  }, [initialized, userId, isGuest, router]);

  useEffect(() => {
      if (!initialized) return;

      const inAuth = segments[0] === "(auth)";
      const inPublicWeb =
        Platform.OS === "web" &&
        (segments[0] === "landing" ||
          (!isStandalonePwa() && ((segments as string[]).length === 0 || segments[0] === "index")));
      const inAdmin = segments[0] === "(admin)";
      const inModeration = segments[0] === "(moderation)";
      const inTabs = segments[0] === "(tabs)";
      const inSuspended = segments[0] === "suspended";
      const inOnboarding = segments[0] === "onboarding";
      const inPendingReview = segments[0] === "pending-review";
      const adminUser = isAdminRole(profile?.role);
      const panelUser = canAccessAdminPanel(profile?.role);
      const moderatorUser = isModeratorRole(profile?.role);
      const suspended = !!profile && isSuspendedProfile(profile);
      const isAuthenticated = !!session || isGuest;

      // A fresh sign-in always starts panel-first for desktop admins.
      if (inAuth) setAdminAppPreview(false);

      if (!isAuthenticated && !inAuth && !inPublicWeb) {
        // Not logged in - send to login
        router.replace("/(auth)/login");
      } else if (isAuthenticated && suspended && !inSuspended) {
        router.replace("/suspended");
      } else if (isAuthenticated && !suspended && inSuspended) {
        router.replace(adminUser && isDesktop ? "/(admin)/" : "/(tabs)/");
      } else if (
        isAuthenticated &&
        !suspended &&
        profile?.role === "guest" &&
        profile.verification_status === "pending" &&
        !inPendingReview &&
        !inAuth &&
        !inPublicWeb
      ) {
        router.replace("/pending-review" as any);
      } else if (
        isAuthenticated &&
        !suspended &&
        !isGuest &&
        !adminUser &&
        profile?.verification_status === "pending" &&
        !inOnboarding &&
        !inAuth &&
        !inPublicWeb
      ) {
        router.replace("/onboarding");
      } else if (isAuthenticated && inAuth) {
        // Panel-first on desktop for campus admins; everyone else (and admins on
        // mobile) goes to the normal app.
        if (adminUser && isDesktop) {
          router.replace("/(admin)/");
        } else if (profileStatus === "loading") {
          return; // profile still loading — decide on the next pass
        } else if (profileStatus === "error") {
          router.replace("/(tabs)/"); // fail open; let the app render degraded
        } else if (
          profile?.role === "guest" &&
          profile.verification_status === "pending"
        ) {
          router.replace("/pending-review" as any);
        } else if (profile?.role === "guest" && profile.verification_status === "unverified") {
          // A visitor who never finished the declaration has nothing to show.
          router.replace("/guest-declaration" as any);
        } else if (
          profile?.role == null ||
          profile.role === "user" ||
          profile.verification_status === "pending" ||
          (profile.role === "student" && profile.verification_status !== "verified")
        ) {
          router.replace("/onboarding");
        } else {
          router.replace("/(tabs)/");
        }
      } else if (
        isAuthenticated &&
        adminUser &&
        isDesktop &&
        inTabs &&
        !isAdminAppPreview()
      ) {
        // The profile can arrive one render after the session, so the auth-screen
        // branch above may already have sent the admin to the feed. Catch that
        // case unless they explicitly chose "Back to App".
        router.replace("/(admin)/");
      } else if (isAuthenticated && inAdmin && !panelUser) {
        // The console scopes itself by role: department admins only get
        // announcements and verification, campus admins get the rest. Anyone
        // without panel access is sent back to the normal app, on any screen.
        router.replace("/(tabs)/");
      } else if (
        isAuthenticated &&
        inModeration &&
        profile &&
        !moderatorUser
      ) {
        // Non-moderator accounts never enter the moderation console.
        router.replace("/(tabs)/");
      }
    }, [session, profile, profileStatus, initialized, segments, isGuest, isDesktop, router]);

  const { isDark, colors } = useTheme();

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.surfacePage },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="landing" />
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="(moderation)" />
        <Stack.Screen name="suspended" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="guest-declaration" />
        <Stack.Screen name="pending-review" />
        <Stack.Screen
          name="create"
          options={{
            presentation: "transparentModal",
            contentStyle: { backgroundColor: "transparent" },
          }}
        />
        <Stack.Screen name="edit-profile" options={{ presentation: "modal" }} />
        <Stack.Screen name="profile/[id]" />
        <Stack.Screen name="post/[id]" />
        <Stack.Screen name="messages/index" />
        <Stack.Screen name="messages/[id]" />
        <Stack.Screen name="find-friends" />
        <Stack.Screen name="saved" />
        <Stack.Screen name="settings" options={{ presentation: "modal" }} />
      </Stack>
      <SettingsSidebar />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    registerServiceWorker();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <NotificationsProvider>
            <PresenceProvider>
              <FloatingChatProvider>
                <SettingsSidebarProvider>
                  <FeedFilterProvider>
                    <ToastProvider>
                      <PwaInstallToast />
                      <OfflineGate>
                        <RouteGuard />
                      </OfflineGate>
                    </ToastProvider>
                  </FeedFilterProvider>
                </SettingsSidebarProvider>
              </FloatingChatProvider>
            </PresenceProvider>
          </NotificationsProvider>
        </AuthProvider>
        {/* App-wide presentation layer: plays the light/dark switch. Kept last
            so any overlay it does render lands on top of the whole tree. */}
        <ThemeTransition />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}