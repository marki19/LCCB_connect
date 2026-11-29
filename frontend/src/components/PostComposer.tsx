import React, { useState } from "react";
import { View, Text, Pressable, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import Avatar from "./Avatar";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { RADIUS, SPACE, elevation, focusRing } from "../lib/tokens";

interface PostComposerProps {
  style?: StyleProp<ViewStyle>;
  onPressPrompt?: () => void;
}

export default function PostComposer({ style, onPressPrompt }: PostComposerProps) {
  const router = useRouter();
  const { profile, isGuest } = useAuth();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  if (isGuest) return null;

  const activeName = profile?.full_name || profile?.username || "You";
  const firstName = activeName.split(" ")[0];

  const handlePrompt = () => {
    if (onPressPrompt) {
      onPressPrompt();
    } else {
      router.push("/create");
    }
  };

  return (
    <View
      style={[
        {
          padding: SPACE.x3,
          backgroundColor: colors.panel,
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: colors.line,
          ...elevation("sm", colors),
        },
        style,
      ]}
    >
      {/* Top row: Avatar + Pill Input */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x4 }}>
        <Avatar name={activeName} avatarUrl={profile?.avatar_url} size={40} />
        <Pressable
          onPress={handlePrompt}
          accessibilityRole="button"
          accessibilityLabel="What's on your mind?"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={({ pressed }: any) => ({
            flex: 1,
            cursor: "pointer",
            opacity: pressed ? 0.85 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          {({ pressed, hovered }: any) => (
            <View
              style={[
                {
                  minHeight: 42,
                  backgroundColor: hovered || pressed ? colors.hoverOverlay : colors.surfaceSunken,
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  borderColor: colors.borderStrong || colors.line,
                  justifyContent: "center",
                  paddingHorizontal: SPACE.x4,
                },
                focusRing(colors, focused),
              ]}
            >
              <Text style={{ color: colors.inkFaint, fontSize: 13 }} numberOfLines={1}>
                {`What's on your mind, ${firstName}?`}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}