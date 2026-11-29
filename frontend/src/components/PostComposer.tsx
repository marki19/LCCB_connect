import React, { useState } from "react";
import { View, Text, Pressable, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { ImagePlus } from "lucide-react-native";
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
      {/* Top row: Avatar + Full-width Pill Input + Quick Photo Shortcut */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x3 }}>
        <Avatar name={activeName} avatarUrl={profile?.avatar_url} size={40} />
        <View style={{ flex: 1 }}>
          <Pressable
            onPress={handlePrompt}
            accessibilityRole="button"
            accessibilityLabel="What's on your mind?"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={({ pressed }: any) => ({
              width: "100%",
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
                    width: "100%",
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
        <Pressable
          onPress={handlePrompt}
          accessibilityRole="button"
          accessibilityLabel="Add photo or file post"
          hitSlop={6}
          style={({ pressed }: any) => ({
            cursor: "pointer",
            opacity: pressed ? 0.75 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          {({ pressed, hovered }: any) => (
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: hovered || pressed ? colors.hoverOverlay : colors.surfaceSunken,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <ImagePlus size={19} color={colors.jade || colors.brand} strokeWidth={2} />
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}