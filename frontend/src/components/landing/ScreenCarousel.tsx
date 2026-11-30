/**
 * ScreenCarousel — Full-scale 3D product showcase displaying both Mobile (left)
 * and Desktop (right) angled inward, with pointer momentum and scroll parallax.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Moon, Sun } from "lucide-react-native";
import PhoneMockup from "./PhoneMockup";

const COBALT_BRIGHT = "#2B62E8";
const BORDER = "rgba(255,255,255,0.1)";
const TEXT_MUTED = "#8595AD";
const FONT_DISPLAY = Platform.OS === "web" ? '"Space Grotesk", system-ui, sans-serif' : undefined;
const FONT_BODY = Platform.OS === "web" ? '"Inter", system-ui, sans-serif' : undefined;

type ThemeMode = "dark" | "light";

const THEMES: Record<
  ThemeMode,
  { mobile: string; desktop: string; label: string }
> = {
  dark: {
    mobile: "/screenshots/screen-mobile-dark.png",
    desktop: "/screenshots/screen-desktop-dark.png",
    label: "Dark Mode",
  },
  light: {
    mobile: "/screenshots/screen-mobile-light.png",
    desktop: "/screenshots/screen-desktop-light.png",
    label: "Light Mode",
  },
};

function DesktopDisplayMockup({
  src,
  width,
}: {
  src: string;
  width: number;
}) {
  const screenHeight = Math.round(width * 0.486);
  return (
    <View style={{ alignItems: "center" }}>
      <View
        style={{
          width,
          borderRadius: 16,
          backgroundColor: "#0B1526",
          borderWidth: 1.5,
          borderColor: "rgba(110, 155, 255, 0.25)",
          overflow: "hidden",
          shadowColor: "#000",
          shadowOffset: { width: -12, height: 28 },
          shadowOpacity: 0.6,
          shadowRadius: 48,
          elevation: 20,
        }}
      >
        {/* Minimal browser chrome */}
        <View
          style={{
            height: 30,
            backgroundColor: "#111E33",
            borderBottomWidth: 1,
            borderBottomColor: "rgba(255,255,255,0.08)",
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 14,
            gap: 7,
          }}
        >
          <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: "#FF5F56" }} />
          <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: "#FFBD2E" }} />
          <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: "#27C93F" }} />
          <View
            style={{
              marginLeft: 12,
              flex: 1,
              maxWidth: 260,
              height: 16,
              borderRadius: 6,
              backgroundColor: "rgba(255,255,255,0.06)",
            }}
          />
        </View>
        <Image
          source={{ uri: src }}
          style={{ width, height: screenHeight, backgroundColor: "#07111E" }}
          resizeMode="contain"
        />
      </View>
      {/* Subtle stand base */}
      <View
        style={{
          width: Math.round(width * 0.14),
          height: 14,
          backgroundColor: "#16243B",
          borderBottomLeftRadius: 4,
          borderBottomRightRadius: 4,
        }}
      />
      <View
        style={{
          width: Math.round(width * 0.3),
          height: 5,
          borderRadius: 3,
          backgroundColor: "rgba(110, 155, 255, 0.22)",
        }}
      />
    </View>
  );
}

export default function ScreenCarousel({
  scrollY,
}: {
  scrollY?: Animated.Value;
}) {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 720;

  // Interactive pointer momentum (demand-driven RAF, cancels once settled)
  const targetTilt = useRef({ x: 0, y: 0 });
  const currentTilt = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const stageRef = useRef<View>(null);

  const scheduleTiltRaf = () => {
    if (Platform.OS !== "web" || rafRef.current !== null) return;
    const tick = () => {
      const dx = targetTilt.current.x - currentTilt.current.x;
      const dy = targetTilt.current.y - currentTilt.current.y;
      if (Math.abs(dx) <= 0.002 && Math.abs(dy) <= 0.002) {
        currentTilt.current = { ...targetTilt.current };
        setTilt({ ...currentTilt.current });
        rafRef.current = null;
        return;
      }
      currentTilt.current.x += dx * 0.1;
      currentTilt.current.y += dy * 0.1;
      setTilt({ x: currentTilt.current.x, y: currentTilt.current.y });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const handlePointerMove = (e: any) => {
    if (Platform.OS !== "web" || !isTablet) return;
    const rect = e.currentTarget?.getBoundingClientRect?.();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    targetTilt.current = { x: nx, y: ny };
    scheduleTiltRaf();
  };

  const handlePointerLeave = () => {
    targetTilt.current = { x: 0, y: 0 };
    scheduleTiltRaf();
  };

  // Scroll parallax offsets for depth separation (only in side-by-side layout)
  const mobileParallax =
    scrollY && isTablet
      ? scrollY.interpolate({
          inputRange: [200, 1400],
          outputRange: [24, -24],
          extrapolate: "clamp",
        })
      : 0;

  const desktopParallax =
    scrollY && isTablet
      ? scrollY.interpolate({
          inputRange: [200, 1400],
          outputRange: [-16, 16],
          extrapolate: "clamp",
        })
      : 0;

  // Maximize screen real estate on desktop/tablet, fit cleanly on mobile
  const containerWidth = Math.min(width - (isDesktop ? 64 : 32), 1320);
  const phoneWidth = isDesktop
    ? Math.round(containerWidth * 0.21)
    : isTablet
    ? Math.round(containerWidth * 0.24)
    : Math.min(200, Math.round((width - 40) * 0.56));
  const desktopWidth = isDesktop
    ? Math.round(containerWidth * 0.72)
    : isTablet
    ? Math.round(containerWidth * 0.68)
    : Math.max(260, width - 40);

  const currentTheme = THEMES[theme];

  return (
    <View
      ref={stageRef}
      style={{ width: "100%", alignItems: "center", gap: 32 }}
      {...(Platform.OS === "web"
        ? ({
            onMouseMove: handlePointerMove,
            onMouseLeave: handlePointerLeave,
          } as any)
        : {})}
    >
      {/* Theme switcher */}
      <View
        style={{
          flexDirection: "row",
          padding: 4,
          borderRadius: 999,
          backgroundColor: "rgba(255,255,255,0.05)",
          borderWidth: 1,
          borderColor: BORDER,
          gap: 4,
        }}
      >
        {(
          [
            { id: "dark", label: "Dark Theme", Icon: Moon },
            { id: "light", label: "Light Theme", Icon: Sun },
          ] as const
        ).map(({ id, label, Icon }) => {
          const selected = theme === id;
          return (
            <Pressable
              key={id}
              onPress={() => setTheme(id)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: selected ? COBALT_BRIGHT : "transparent",
                ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
              }}
            >
              <Icon size={14} color={selected ? "#FFFFFF" : TEXT_MUTED} />
              <Text
                style={{
                  fontFamily: FONT_BODY,
                  color: selected ? "#FFFFFF" : TEXT_MUTED,
                  fontSize: 13,
                  fontWeight: selected ? "700" : "500",
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Dual-Device 3D Angled Stage: Mobile (left) + Desktop (right) */}
      <View
        style={{
          width: "100%",
          maxWidth: 1320,
          flexDirection: isTablet ? "row" : "column",
          alignItems: "center",
          justifyContent: "center",
          gap: isDesktop ? 24 : 28,
          paddingVertical: isDesktop ? 24 : 8,
        }}
      >
        {/* Left: Mobile standing angled inward toward right */}
        <Animated.View
          style={{
            zIndex: 2,
            transform: [{ translateY: mobileParallax }],
          }}
        >
          <View
            style={
              Platform.OS === "web" && isTablet
                ? ({
                    transform: `perspective(1400px) rotateY(${
                      14 + tilt.x * 5
                    }deg) rotateX(${2 - tilt.y * 4}deg)`,
                    transformStyle: "preserve-3d",
                  } as any)
                : undefined
            }
          >
            <PhoneMockup src={currentTheme.mobile} width={phoneWidth} />
          </View>
        </Animated.View>

        {/* Right: Desktop standing angled inward toward left */}
        <Animated.View
          style={{
            zIndex: 1,
            transform: [{ translateY: desktopParallax }],
          }}
        >
          <View
            style={
              Platform.OS === "web" && isTablet
                ? ({
                    transform: `perspective(1400px) rotateY(${
                      -11 + tilt.x * 4
                    }deg) rotateX(${2 - tilt.y * 3}deg)`,
                    transformStyle: "preserve-3d",
                  } as any)
                : undefined
            }
          >
            <DesktopDisplayMockup src={currentTheme.desktop} width={desktopWidth} />
          </View>
        </Animated.View>
      </View>

      {/* Subtle hardware caption */}
      <Text
        style={{
          fontFamily: FONT_DISPLAY,
          color: TEXT_MUTED,
          fontSize: 12,
          letterSpacing: 1.4,
          textTransform: "uppercase",
        }}
      >
        Mobile &amp; Desktop · {currentTheme.label}
      </Text>
    </View>
  );
}
