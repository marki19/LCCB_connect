import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Bell,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react-native";
import { useTheme } from "./ThemeContext";
import { useAuth } from "./AuthContext";
import { onNotification, onMessage, type NotificationEvent, type MessageEvent } from "../lib/realtime";
import { presentLocalNotification } from "../lib/push";

export type ToastTone = "success" | "info" | "error" | "warning";

export interface ToastOptions {
  title?: string;
  message: string;
  tone?: ToastTone;
  icon?: React.ReactNode;
  duration?: number;
  onPress?: () => void;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors, isDark } = useTheme();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const [activeToast, setActiveToast] = useState<ToastOptions | null>(null);
  const [anim] = useState(() => new Animated.Value(0));
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const hideToast = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    Animated.timing(anim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setActiveToast(null);
    });
  }, [anim]);

  const showToast = useCallback(
    (options: ToastOptions) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      setActiveToast(options);
      Animated.spring(anim, {
        toValue: 1,
        useNativeDriver: true,
        bounciness: 4,
        speed: 12,
      }).start();

      const duration = options.duration ?? 5000;
      if (duration > 0) {
        timeoutRef.current = setTimeout(() => {
          hideToast();
        }, duration);
      }
    },
    [anim, hideToast]
  );

  // Listen to realtime notifications from Supabase
  // Web: shows in-app floating toast banner
  // Mobile: triggers native device OS notification (heads-up / status-bar drawer)
  useEffect(() => {
    const unsubNotif = onNotification((evt: NotificationEvent) => {
      if (evt.action === "INSERT" && !evt.notification.is_read) {
        const notif = evt.notification;
        const isAnnouncement = notif.type === "announcement";
        const title = isAnnouncement ? "Campus Announcement" : "LCCB Connect";
        const body = notif.message || (isAnnouncement ? "New campus announcement" : "New notification");

        showToast({
          title: isAnnouncement ? "Campus Announcement" : undefined,
          message: body,
          tone: isAnnouncement ? "success" : "info",
          onPress: () => {
            hideToast();
            if (isAnnouncement && notif.target_id) {
              router.push(`/post/${notif.target_id}` as any);
            } else {
              router.push("/(tabs)/notifications" as any);
            }
          },
        });

        if (Platform.OS !== "web") {
          // Mobile: also trigger native OS notification for drawer/background
          void presentLocalNotification({
            title,
            body,
            data: {
              type: notif.type,
              targetId: notif.target_id,
            },
          });
        }
      }
    });

    const unsubMsg = onMessage((evt: MessageEvent) => {
      if (Platform.OS === "web") return;
      // On mobile, pop a native notification for incoming messages from others
      if (evt.action === "INSERT" && evt.message && evt.message.sender_id !== session?.user?.id) {
        const rawBody = evt.message.body || "Sent an attachment";
        const preview = rawBody.length > 80 ? `${rawBody.slice(0, 80)}…` : rawBody;
        void presentLocalNotification({
          title: "New Message",
          body: preview,
          data: {
            conversationId: evt.message.conversation_id,
            type: "new_message",
          },
        });
      }
    });

    return () => {
      unsubNotif();
      unsubMsg();
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [showToast, hideToast, router, session?.user?.id]);

  const tone = activeToast?.tone || "success";
  const isDesktop = Platform.OS === "web" && width >= 768;

  // Visual tokens tailored to tone
  const toneStyle = {
    success: {
      accent: colors.success,
      badgeBg: colors.successSurface || colors.jadeWash,
      text: colors.successText || colors.success,
      defaultIcon: <CheckCircle2 size={16} color={colors.success} strokeWidth={2.2} />,
    },
    info: {
      accent: colors.primary,
      badgeBg: colors.primarySurface || colors.brandWash,
      text: colors.primary,
      defaultIcon: <Bell size={16} color={colors.primary} strokeWidth={2.2} />,
    },
    error: {
      accent: colors.destructive,
      badgeBg: colors.destructiveSurface,
      text: colors.destructiveText || colors.destructive,
      defaultIcon: <AlertCircle size={16} color={colors.destructive} strokeWidth={2.2} />,
    },
    warning: {
      accent: colors.gold,
      badgeBg: colors.goldSurface || colors.accentWash,
      text: colors.goldText || colors.warning,
      defaultIcon: <AlertCircle size={16} color={colors.gold} strokeWidth={2.2} />,
    },
  }[tone];

  const topOffset = Math.max(insets.top, 16) + 8;
  const bottomOffset = Math.max(insets.bottom, 16) + 12;
  const cardWidth = isDesktop ? Math.min(380, width - 48) : Math.min(420, width - 32);

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {activeToast && (
        <Animated.View
          style={[
            styles.container,
            isDesktop
              ? { top: topOffset, right: 24, left: undefined, alignItems: "flex-end" }
              : { bottom: bottomOffset, left: 16, right: 16, alignItems: "center" },
            {
              opacity: anim,
              transform: isDesktop
                ? [
                    {
                      translateX: anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [24, 0],
                      }),
                    },
                  ]
                : [
                    {
                      translateY: anim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [24, 0],
                      }),
                    },
                  ],
            },
          ]}
          pointerEvents="box-none"
        >
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={activeToast.onPress}
            disabled={!activeToast.onPress}
            style={[
              styles.toast,
              {
                width: cardWidth,
                backgroundColor: isDark ? (colors.surfaceElevated || colors.surface) : colors.surfaceElevated,
                borderColor: colors.borderStrong || colors.line,
                borderLeftColor: toneStyle.accent,
              },
            ]}
          >
            <View style={[styles.iconBadge, { backgroundColor: toneStyle.badgeBg }]}>
              {activeToast.icon ?? toneStyle.defaultIcon}
            </View>

            <View style={styles.content}>
              {activeToast.title ? (
                <Text
                  style={[styles.title, { color: colors.textPrimary }]}
                  numberOfLines={1}
                >
                  {activeToast.title}
                </Text>
              ) : null}
              <Text
                style={[
                  styles.message,
                  { color: activeToast.title ? colors.textSecondary : colors.textPrimary },
                ]}
                numberOfLines={3}
              >
                {activeToast.message}
              </Text>
            </View>

            <TouchableOpacity
              onPress={hideToast}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={styles.closeButton}
              accessibilityLabel="Dismiss notification"
            >
              <X size={15} color={colors.textTertiary} />
            </TouchableOpacity>
          </TouchableOpacity>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    zIndex: 99999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 10,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  content: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 2,
  },
  message: {
    fontSize: 13.5,
    fontWeight: "500",
    lineHeight: 18,
  },
  closeButton: {
    marginLeft: 10,
    padding: 4,
    borderRadius: 6,
  },
});

