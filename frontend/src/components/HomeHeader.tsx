import React from "react";
import {
  View,
  Text,
  Pressable,
  Image,
  Platform,
  useWindowDimensions,
  StatusBar,
} from "react-native";
import { Search, MessageSquare, UserPlus, Megaphone } from "lucide-react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../contexts/ThemeContext";
import { useAuth } from "../contexts/AuthContext";
import { canAccessAdminPanel } from "../lib/roles";
import { elevation, RADIUS, SPACE, TYPE } from "../lib/tokens";

type Props = {
  onMenuPress: () => void;
  unreadCount?: number;
};

function IconButton({
  onPress,
  label,
  icon: Icon,
  iconColor,
  backgroundColor,
  borderColor,
  badgeCount = 0,
  size = 38,
}: {
  onPress: () => void;
  label: string;
  icon: any;
  iconColor: string;
  backgroundColor: string;
  borderColor?: string;
  badgeCount?: number;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed, hovered }: any) => ({
        width: size,
        height: size,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        borderColor: borderColor ?? colors.line,
        backgroundColor: hovered ? colors.hoverOverlay : backgroundColor,
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        opacity: pressed ? 0.72 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Icon size={size <= 36 ? 17 : 19} color={iconColor} strokeWidth={2.1} />
      {badgeCount > 0 ? (
        <View
          style={{
            position: "absolute",
            top: 5,
            right: 5,
            minWidth: 17,
            height: 17,
            borderRadius: 9,
            paddingHorizontal: 4,
            backgroundColor: colors.destructiveSurface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: colors.destructiveText, fontSize: 9, fontWeight: "800" }}>
            {badgeCount > 99 ? "99+" : badgeCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function HomeHeader({ onMenuPress, unreadCount = 0 }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const { profile } = useAuth();
  const isDesktopWeb = Platform.OS === "web" && width >= 768;
  const compact = width < 380;
  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0
  );
  const canOpenAdminPanel = canAccessAdminPanel(profile?.role);

  // On desktop web, the top navigation bar is already rendered by _layout.tsx
  if (isDesktopWeb) {
    return null;
  }

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        paddingTop: topInset + (Platform.OS === "android" ? 4 : 4),
        paddingBottom: 6,
        paddingHorizontal: SPACE.x3,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
        ...elevation("sm", colors),
      }}
    >
      {/* Left: clickable logo & wordmark to open drawer */}
      <Pressable
        onPress={onMenuPress}
        accessibilityRole="button"
        accessibilityLabel="Open sidebar menu"
        style={({ pressed }: any) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: SPACE.x2,
          minWidth: 0,
          flexShrink: 0,
          cursor: "pointer",
          opacity: pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        })}
      >
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: RADIUS.sm,
            backgroundColor: colors.panelInset,
            borderWidth: 1,
            borderColor: colors.line,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Image
            source={require("../../assets/images/logo-seal.png")}
            style={{ width: 22, height: 22 }}
            resizeMode="contain"
          />
        </View>
        <Text
          numberOfLines={1}
          style={{
            ...TYPE.title,
            fontSize: compact ? 15 : 16,
            color: colors.ink,
            letterSpacing: -0.4,
            fontWeight: "700",
          }}
        >
          LCCB <Text style={{ color: colors.brand }}>Connect</Text>
        </Text>
      </Pressable>

      {/* Right: search, find friends, admin/announcements, messages */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: compact ? 6 : SPACE.x2 }}>
        <IconButton
          onPress={() => router.push("/(tabs)/search")}
          label="Search the repository"
          icon={Search}
          iconColor={colors.inkSoft}
          backgroundColor={colors.panelInset}
          size={compact ? 35 : 38}
        />
        <IconButton
          onPress={() => router.push("/find-friends")}
          label="Find friends"
          icon={UserPlus}
          iconColor={colors.inkSoft}
          backgroundColor={colors.panelInset}
          size={compact ? 35 : 38}
        />
        {canOpenAdminPanel ? (
          <IconButton
            onPress={() => router.push("/(admin)" as any)}
            label="Open admin console"
            icon={Megaphone}
            iconColor={colors.brand}
            backgroundColor={colors.brandWash}
            borderColor={colors.brand + "44"}
            size={compact ? 35 : 38}
          />
        ) : null}
        <IconButton
          onPress={() => router.push("/(tabs)/messages")}
          label={unreadCount > 0 ? `Messages, ${unreadCount} unread` : "Open messages"}
          icon={MessageSquare}
          iconColor={colors.brand}
          backgroundColor={colors.brandWash}
          borderColor={colors.brand + "44"}
          badgeCount={unreadCount}
          size={compact ? 35 : 38}
        />
      </View>
    </View>
  );
}
