/**
 * LCCB Connect — Enhanced Interactive Landing Page v2
 *
 * Sections:
 * 0. Sticky Navbar
 * 1. Hero — Three.js particle background + bold headline + hero card
 * 2. Stats strip
 * 3. App Showcase — Phone carousel with mockups
 * 4. How it Works — 3-step numbered flow
 * 5. Features — Bento-box grid
 * 6. Access Roles — Who can join (Student, Faculty, Guest)
 * 8. Download / Install — PWA + Android placeholder + iOS guide
 * 9. Final CTA
 * 10. Footer
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import QRCode from "qrcode";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import {
  ArrowRight,
  BookOpen,
  CheckCircle,
  Compass,
  Download,
  FileText,
  GraduationCap,
  Lock,
  MessageSquare,
  Search,
  Share,
  ShieldCheck,
  Smartphone,
  Star,
  Users,
  Zap,
} from "lucide-react-native";
import { RADIUS, SPACE } from "../../lib/tokens";
import { usePwaInstall } from "../../lib/pwa";
import ScreenCarousel from "./ScreenCarousel";

// Three.js background — only loaded on web
let ThreeBackground: React.ComponentType<{ style?: React.CSSProperties }> | null = null;
if (Platform.OS === "web") {
  // Dynamic lazy import to avoid native bundle bloat
  const { default: Bg } = require("./ThreeBackground");
  ThreeBackground = Bg;
}

// ─── Palette ──────────────────────────────────────────────────────────────────
const COBALT        = "#0E3C9C";
const COBALT_BRIGHT = "#2B62E8";
const COBALT_LIGHT  = "#6E9BFF";
const GOLD          = "#F2B21B";
const GOLD_DIM      = "#C98A00";
const JADE          = "#17A97C";
const NAVY          = "#07111E";
const NAVY_ALT      = "#0A1830";
const NAVY_CARD     = "#0F1E35";
const INK           = "#F0F4FC";
const TEXT_SEC      = "#B3C0D4";
const TEXT_MUTED    = "#8595AD";
const BORDER        = "rgba(255,255,255,0.08)";
const BORDER_GOLD   = "rgba(242,178,27,0.3)";
const BORDER_COBALT = "rgba(43,98,232,0.28)";

// Two-font editorial pairing (Space Grotesk display + Inter body)
const FONT_DISPLAY = Platform.OS === "web" ? '"Space Grotesk", system-ui, sans-serif' : undefined;
const FONT_BODY    = Platform.OS === "web" ? '"Inter", system-ui, sans-serif' : undefined;

// ─── Helper atoms ─────────────────────────────────────────────────────────────
function SectionLabel({ children, color = GOLD }: { children: string; color?: string }) {
  return (
    <Text
      style={{
        fontFamily: FONT_DISPLAY,
        color,
        fontSize: 11,
        fontWeight: "700",
        letterSpacing: 1.8,
        marginBottom: 10,
        textTransform: "uppercase",
      }}
    >
      {children}
    </Text>
  );
}

/**
 * Scroll-triggered reveal animation (IntersectionObserver on web).
 */
function RevealSection({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  const anim = useRef(new Animated.Value(Platform.OS === "web" ? 0 : 1)).current;
  const ref = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node || typeof IntersectionObserver === "undefined") {
      anim.setValue(1);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          Animated.timing(anim, {
            toValue: 1,
            duration: 550,
            delay,
            useNativeDriver: Platform.OS !== "web",
          }).start();
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [anim, delay]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [28, 0],
  });

  return (
    <View ref={ref}>
      <Animated.View
        style={{
          opacity: anim,
          transform: [{ translateY }],
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

/**
 * Generates a real scannable QR code using `qrcode`.
 */
function RealQrCode({ url, size = 196 }: { url: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 2,
      color: { dark: "#07111E", light: "#FFFFFF" },
      errorCorrectionLevel: "M",
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url, size]);

  if (!dataUrl) {
    return <View style={{ width: size, height: size, backgroundColor: "#F3F4F6", borderRadius: 8 }} />;
  }

  return (
    <Image
      source={{ uri: dataUrl }}
      style={{ width: size, height: size, borderRadius: 6 }}
      resizeMode="contain"
      accessibilityLabel={`QR code for ${url}`}
    />
  );
}

function FeaturePill({ label, color }: { label: string; color: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}
    >
      <CheckCircle size={14} color={color} strokeWidth={2.5} />
      <Text style={{ color: TEXT_SEC, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function LandingPage() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const isTablet  = width >= 640;
  const W = { maxWidth: 1160, width: "100%" as const, alignSelf: "center" as const };
  const PX = isTablet ? 32 : 20;

  const { canPromptInstall, showIosGuide, promptInstall, isStandalone } = usePwaInstall();
  const [installTipOpen, setInstallTipOpen] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;

  const liveUrl =
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.location.origin
      : "https://lccb-connect.vercel.app";

  const handleInstall = async () => {
    if (canPromptInstall) {
      const accepted = await promptInstall();
      if (accepted) {
        setInstallTipOpen(false);
        return;
      }
    }
    setInstallTipOpen((v) => !v);
  };

  // ── Accordion FAQ state ──────────────────────────────────────────────────
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const faqAnims = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;

  const toggleFaq = useCallback(
    (i: number) => {
      const isOpen = openFaq === i;
      if (openFaq !== null && openFaq !== i) {
        Animated.timing(faqAnims[openFaq], {
          toValue: 0,
          duration: 200,
          useNativeDriver: false,
        }).start();
      }
      Animated.timing(faqAnims[i], {
        toValue: isOpen ? 0 : 1,
        duration: 220,
        useNativeDriver: false,
      }).start();
      setOpenFaq(isOpen ? null : i);
    },
    [openFaq, faqAnims]
  );

  // ─── Navbar ───────────────────────────────────────────────────────────────
  const Navbar = (
    <View
      style={{
        backgroundColor: "rgba(7,17,30,0.90)",
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
        zIndex: 100,
      }}
    >
      <View
        style={{
          ...W,
          paddingHorizontal: PX,
          paddingVertical: 13,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: "rgba(255,255,255,0.07)",
              borderWidth: 1,
              borderColor: BORDER,
              alignItems: "center",
              justifyContent: "center",
              padding: 3,
            }}
          >
            <Image
              source={require("../../../assets/images/logo-seal.png")}
              style={{ width: "100%", height: "100%" }}
              resizeMode="contain"
            />
          </View>
          <Text
            numberOfLines={1}
            style={{ fontFamily: FONT_DISPLAY, color: INK, fontWeight: "700", fontSize: isTablet ? 15 : 13.5, letterSpacing: 0.4, flexShrink: 1 }}
          >
            LCCB <Text style={{ color: COBALT_BRIGHT }}>CONNECT</Text>
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: isTablet ? 8 : 6, flexShrink: 0 }}>
          <Pressable
            onPress={() => router.push("/(auth)/login")}
            style={({ pressed }) => ({
              paddingHorizontal: isTablet ? 16 : 11,
              paddingVertical: 8,
              borderRadius: RADIUS.md,
              borderWidth: 1,
              borderColor: BORDER,
              backgroundColor: pressed ? "rgba(255,255,255,0.07)" : "transparent",
            })}
          >
            <Text style={{ fontFamily: FONT_BODY, color: INK, fontWeight: "600", fontSize: isTablet ? 13 : 12 }}>Sign in</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push("/(auth)/register")}
            style={({ pressed }) => ({
              paddingHorizontal: isTablet ? 16 : 12,
              paddingVertical: 8,
              borderRadius: RADIUS.md,
              backgroundColor: COBALT_BRIGHT,
              opacity: pressed ? 0.88 : 1,
            })}
          >
            <Text style={{ fontFamily: FONT_BODY, color: "#fff", fontWeight: "700", fontSize: isTablet ? 13 : 12 }}>Join now</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  // ─── Hero ─────────────────────────────────────────────────────────────────
  const Hero = (
    <View style={{ position: "relative", overflow: "hidden" }}>
      {/* Three.js animated background */}
      {ThreeBackground && (
        <ThreeBackground style={{ zIndex: 0 }} />
      )}

      <LinearGradient
        colors={["#061629CC", "#0A1E3ACC", "#071428EE"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 }}
      />

      <View style={{ position: "relative", zIndex: 2 }}>
        <View
          style={{
            ...W,
            paddingHorizontal: PX,
            paddingTop: isDesktop ? 100 : 72,
            paddingBottom: isDesktop ? 80 : 60,
            flexDirection: isDesktop ? "row" : "column",
            alignItems: isDesktop ? "center" : "stretch",
            gap: isDesktop ? 72 : 48,
          }}
        >
          {/* Copy */}
          <View style={{ flex: 1 }}>
            {/* Badge */}
            <View
              style={{
                alignSelf: "flex-start",
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 14,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: "rgba(242,178,27,0.1)",
                borderWidth: 1,
                borderColor: BORDER_GOLD,
                marginBottom: 24,
              }}
            >
              <GraduationCap size={13} color={GOLD} strokeWidth={2.5} />
              <Text style={{ color: GOLD, fontSize: 11, fontWeight: "700", letterSpacing: 1.3 }}>
                EST. 1919 · LA CONSOLACION COLLEGE BACOLOD
              </Text>
            </View>

            <Text
              style={{
                fontFamily: FONT_DISPLAY,
                fontSize: isDesktop ? 64 : isTablet ? 46 : 36,
                lineHeight: isDesktop ? 70 : isTablet ? 52 : 42,
                fontWeight: "700",
                color: INK,
                letterSpacing: -1.6,
                marginBottom: 20,
              }}
            >
              Your campus.{"\n"}
              <Text style={{ color: COBALT_BRIGHT }}>All in one</Text>
              {"\n"}network.
            </Text>

            <Text
              style={{
                fontSize: isDesktop ? 18 : 15,
                lineHeight: isDesktop ? 28 : 24,
                color: TEXT_SEC,
                marginBottom: 36,
                maxWidth: 500,
              }}
            >
              Share projects, archive your capstone, connect with classmates and faculty —
              inside the official academic platform of La Consolacion College Bacolod.
            </Text>

            {/* CTA row */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
              <Pressable
                onPress={() => router.push("/(auth)/register")}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  backgroundColor: COBALT_BRIGHT,
                  paddingHorizontal: 24,
                  paddingVertical: 15,
                  borderRadius: RADIUS.md,
                  opacity: pressed ? 0.88 : 1,
                })}
              >
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 15 }}>Get started free</Text>
                <ArrowRight size={16} color="#fff" strokeWidth={2.5} />
              </Pressable>
              <Pressable
                onPress={() => router.push("/(auth)/login")}
                style={({ pressed }) => ({
                  borderWidth: 1,
                  borderColor: BORDER,
                  backgroundColor: pressed ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.03)",
                  paddingHorizontal: 24,
                  paddingVertical: 15,
                  borderRadius: RADIUS.md,
                })}
              >
                <Text style={{ color: INK, fontWeight: "700", fontSize: 15 }}>Sign in</Text>
              </Pressable>
            </View>

            {/* Trust strip */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 20 }}>
              {[
                { icon: ShieldCheck, label: "Verified campus access" },
                { icon: Lock, label: "Encrypted & secure" },
                { icon: Zap, label: "Free for all students" },
              ].map(({ icon: Icon, label }) => (
                <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                  <Icon size={14} color={JADE} strokeWidth={2.3} />
                  <Text style={{ color: TEXT_MUTED, fontSize: 12, fontWeight: "600" }}>{label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Hero mockup card */}
          <View
            style={{
              width: isDesktop ? 420 : "100%",
              backgroundColor: NAVY_CARD,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: BORDER,
              overflow: "hidden",
            }}
          >
            <LinearGradient
              colors={[COBALT, "#0B2F78"]}
              style={{ padding: 24, gap: 4 }}
            >
              <Text style={{ color: "rgba(255,255,255,0.6)", fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>
                CAMPUS FEED — LIVE PREVIEW
              </Text>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 20 }}>
                La Consolacion College Bacolod
              </Text>
            </LinearGradient>
            <View style={{ padding: 20, gap: 12 }}>
              {[
                { dept: "SBIT", title: "Capstone Expo 2026 — register now", time: "2h ago", accent: COBALT_BRIGHT },
                { dept: "ARFIEN", title: "Portfolio critique: open submissions", time: "5h ago", accent: JADE },
                { dept: "SSLATE", title: "Research colloquium — Dec 12", time: "1d ago", accent: GOLD_DIM },
              ].map((item, i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-start",
                    gap: 12,
                    paddingBottom: 12,
                    borderBottomWidth: i < 2 ? 1 : 0,
                    borderBottomColor: BORDER,
                  }}
                >
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 6,
                      backgroundColor: `${item.accent}22`,
                      borderWidth: 1,
                      borderColor: `${item.accent}44`,
                    }}
                  >
                    <Text style={{ color: item.accent, fontSize: 10, fontWeight: "800" }}>{item.dept}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: INK, fontSize: 13, fontWeight: "600", lineHeight: 18 }}>
                      {item.title}
                    </Text>
                    <Text style={{ color: TEXT_MUTED, fontSize: 11, marginTop: 3 }}>{item.time}</Text>
                  </View>
                </View>
              ))}
              <Pressable
                onPress={() => router.push("/(auth)/register")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  backgroundColor: COBALT_BRIGHT,
                  borderRadius: RADIUS.md,
                  padding: 13,
                  marginTop: 4,
                }}
              >
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>
                  Join to see the full feed
                </Text>
                <ArrowRight size={15} color="#fff" strokeWidth={2.5} />
              </Pressable>
            </View>
          </View>
        </View>

        {/* Stats strip */}
        <View style={{ borderTopWidth: 1, borderTopColor: BORDER }}>
          <View
            style={{
              ...W,
              paddingHorizontal: PX,
              paddingVertical: 24,
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-around",
            }}
          >
            {[
              { value: "1919", label: "Established" },
              { value: "3", label: "Academic Colleges" },
              { value: "100%", label: "Free for students" },
              { value: "PWA", label: "Installable on any device" },
            ].map(({ value, label }) => (
              <View key={label} style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 8 }}>
                <Text style={{ color: INK, fontSize: isTablet ? 28 : 22, fontWeight: "900", letterSpacing: -0.5 }}>
                  {value}
                </Text>
                <Text style={{ color: TEXT_MUTED, fontSize: 12, fontWeight: "600", marginTop: 2 }}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );

  // ─── App Showcase (Full-Scale Dual-Device 3D Showcase) ────────────────────
  const AppShowcase = (
    <View style={{ backgroundColor: NAVY_ALT, overflow: "hidden" }}>
      <View
        style={{
          maxWidth: 1360,
          width: "100%",
          alignSelf: "center",
          paddingHorizontal: PX,
          paddingVertical: isDesktop ? 84 : 56,
          minHeight: isDesktop ? 760 : undefined,
          justifyContent: "center",
          alignItems: "center",
          gap: 12,
        }}
      >
        <SectionLabel>Cross-platform experience</SectionLabel>
        <Text
          style={{
            fontFamily: FONT_DISPLAY,
            color: INK,
            fontSize: isDesktop ? 42 : 28,
            fontWeight: "700",
            letterSpacing: -0.9,
            textAlign: "center",
            marginBottom: 24,
            maxWidth: 640,
          }}
        >
          Designed for mobile and desktop,{"\n"}built to feel native everywhere.
        </Text>

        <ScreenCarousel scrollY={scrollY} />
      </View>
    </View>
  );

  // ─── Download / Install ───────────────────────────────────────────────────
  const DownloadSection = (
    <View style={{ backgroundColor: NAVY }}>
      <View
        style={{
          ...W,
          paddingHorizontal: PX,
          paddingVertical: isDesktop ? 80 : 60,
        }}
      >
        <View
          style={{
            flexDirection: isDesktop ? "row" : "column",
            gap: 32,
            backgroundColor: NAVY_CARD,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: BORDER,
            overflow: "hidden",
          }}
        >
          {/* Left content */}
          <LinearGradient
            colors={[`${COBALT}50`, "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1, padding: isDesktop ? 40 : 28 }}
          >
            <SectionLabel>Get the app</SectionLabel>
            <Text
              style={{
                color: INK,
                fontSize: isDesktop ? 32 : 24,
                fontWeight: "900",
                letterSpacing: -0.5,
                marginBottom: 12,
              }}
            >
              Install LCCB Connect on any device
            </Text>
            <Text style={{ color: TEXT_SEC, fontSize: 15, lineHeight: 24, marginBottom: 28 }}>
              Works as a full native-like app on iOS, Android, and desktop — no App Store
              required. Install directly from your browser for instant access.
            </Text>

            {/* Install options */}
            <View style={{ gap: 14 }}>
              {/* Unified PWA Install Button (Android + iOS) */}
              {Platform.OS === "web" && !isStandalone && (
                <Pressable
                  onPress={() => void handleInstall()}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                    backgroundColor: pressed ? `${COBALT_BRIGHT}26` : `${COBALT_BRIGHT}18`,
                    borderWidth: 1,
                    borderColor: BORDER_COBALT,
                    borderRadius: RADIUS.md,
                    padding: 16,
                    cursor: "pointer",
                  })}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      backgroundColor: COBALT_BRIGHT,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Download size={22} color="#fff" strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: FONT_DISPLAY, color: INK, fontWeight: "700", fontSize: 15 }}>
                      Install Web App (PWA)
                    </Text>
                    <Text style={{ fontFamily: FONT_BODY, color: TEXT_MUTED, fontSize: 12, marginTop: 2 }}>
                      {canPromptInstall
                        ? "Installable on Android & iOS — tap to prompt installation"
                        : "Installable on Android & iOS — tap for quick Add to Home Screen steps"}
                    </Text>
                  </View>
                  <ArrowRight size={18} color={COBALT_BRIGHT} strokeWidth={2.5} />
                </Pressable>
              )}

              {/* Expanded Android & iOS Install Guide */}
              {installTipOpen && (
                <View
                  style={{
                    backgroundColor: `${COBALT}18`,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: BORDER_COBALT,
                    padding: 16,
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                    <Share size={17} color={COBALT_LIGHT} strokeWidth={2.2} style={{ marginTop: 2 }} />
                    <Text style={{ fontFamily: FONT_BODY, color: TEXT_SEC, fontSize: 13, lineHeight: 20, flex: 1 }}>
                      <Text style={{ color: INK, fontWeight: "700" }}>iOS (Safari): </Text>
                      Tap the <Text style={{ color: INK, fontWeight: "700" }}>Share</Text> button, then choose{" "}
                      <Text style={{ color: INK, fontWeight: "700" }}>Add to Home Screen</Text>.
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                    <Smartphone size={17} color={JADE} strokeWidth={2.2} style={{ marginTop: 2 }} />
                    <Text style={{ fontFamily: FONT_BODY, color: TEXT_SEC, fontSize: 13, lineHeight: 20, flex: 1 }}>
                      <Text style={{ color: INK, fontWeight: "700" }}>Android / Desktop (Chrome): </Text>
                      Open the browser menu (<Text style={{ color: INK, fontWeight: "700" }}>⋮</Text>) and tap{" "}
                      <Text style={{ color: INK, fontWeight: "700" }}>Install app</Text> or{" "}
                      <Text style={{ color: INK, fontWeight: "700" }}>Add to Home screen</Text>.
                    </Text>
                  </View>
                </View>
              )}

              {/* Android APK — placeholder */}
              <Pressable
                onPress={() =>
                  void Linking.openURL(
                    "https://github.com/marki19/LCCB_connect/releases/latest"
                  ).catch(() => {})
                }
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  backgroundColor: pressed ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.03)",
                  borderWidth: 1,
                  borderColor: BORDER,
                  borderRadius: RADIUS.md,
                  padding: 16,
                })}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: "rgba(23, 169, 124, 0.14)",
                    borderWidth: 1,
                    borderColor: "rgba(23, 169, 124, 0.28)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Smartphone size={22} color={JADE} strokeWidth={2.1} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontFamily: FONT_DISPLAY, color: INK, fontWeight: "700", fontSize: 15 }}>
                      Android APK
                    </Text>
                    <View
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 6,
                        backgroundColor: `${GOLD}22`,
                        borderWidth: 1,
                        borderColor: BORDER_GOLD,
                      }}
                    >
                      <Text style={{ fontFamily: FONT_BODY, color: GOLD, fontSize: 10, fontWeight: "700" }}>
                        COMING SOON
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontFamily: FONT_BODY, color: TEXT_MUTED, fontSize: 12, marginTop: 2 }}>
                    Native Android build — publishing on GitHub
                  </Text>
                </View>
                <ArrowRight size={18} color={TEXT_MUTED} strokeWidth={2.5} />
              </Pressable>
            </View>
          </LinearGradient>

          {/* Right: Real scannable QR code */}
          <View
            style={{
              width: isDesktop ? 320 : "100%",
              alignItems: "center",
              justifyContent: "center",
              padding: 32,
              gap: 16,
            }}
          >
            <View
              style={{
                width: 220,
                height: 220,
                borderRadius: 20,
                backgroundColor: "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
                padding: 12,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 12 },
                shadowOpacity: 0.35,
                shadowRadius: 24,
              }}
            >
              <RealQrCode url={liveUrl} size={196} />
            </View>
            <Text style={{ fontFamily: FONT_BODY, color: TEXT_SEC, fontSize: 13, fontWeight: "600", textAlign: "center" }}>
              Scan with your phone camera to open &amp; install
            </Text>
            <Text style={{ fontFamily: FONT_BODY, color: TEXT_MUTED, fontSize: 11.5, textAlign: "center" }}>
              {liveUrl.replace(/^https?:\/\//, "")}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );

  // ─── How It Works ─────────────────────────────────────────────────────────
  const HowItWorks = (
    <View style={{ backgroundColor: NAVY_ALT }}>
      <View style={{ ...W, paddingHorizontal: PX, paddingVertical: isDesktop ? 80 : 56 }}>
        <SectionLabel>How it works</SectionLabel>
        <Text
          style={{
            color: INK,
            fontSize: isDesktop ? 36 : 26,
            fontWeight: "900",
            letterSpacing: -0.5,
            marginBottom: 48,
            maxWidth: 540,
          }}
        >
          From sign-up to your first campus post in three steps
        </Text>

        <View style={{ flexDirection: isDesktop ? "row" : "column", gap: isDesktop ? 0 : 32 }}>
          {[
            {
              num: "01", title: "Create your account",
              desc: "Sign up with your official @lccbonline.edu.ph Google account for instant campus verification, or use a student ID and password.",
              icon: GraduationCap, color: COBALT_BRIGHT,
            },
            {
              num: "02", title: "Get verified",
              desc: "An admin confirms your enrollment. Guest accounts submit a brief access request to browse public campus content.",
              icon: ShieldCheck, color: JADE,
            },
            {
              num: "03", title: "Connect & create",
              desc: "Post projects, archive your capstone, message classmates, and stay up-to-date on announcements from your department.",
              icon: Compass, color: GOLD,
            },
          ].map(({ num, title, desc, icon: Icon, color }, i) => (
            <View
              key={num}
              style={{
                flex: 1,
                paddingHorizontal: isDesktop ? 32 : 0,
                borderLeftWidth: isDesktop && i > 0 ? 1 : 0,
                borderLeftColor: BORDER,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 20 }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 14,
                    backgroundColor: `${color}18`,
                    borderWidth: 1,
                    borderColor: `${color}30`,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon size={22} color={color} strokeWidth={2.2} />
                </View>
                <Text style={{ color, fontSize: 36, fontWeight: "900", letterSpacing: -1, lineHeight: 36 }}>
                  {num}
                </Text>
              </View>
              <Text style={{ color: INK, fontSize: 18, fontWeight: "800", marginBottom: 10 }}>{title}</Text>
              <Text style={{ color: TEXT_SEC, fontSize: 14, lineHeight: 22 }}>{desc}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );

  // ─── Features Bento Grid ──────────────────────────────────────────────────
  const Features = (
    <View style={{ backgroundColor: NAVY }}>
      <View style={{ ...W, paddingHorizontal: PX, paddingVertical: isDesktop ? 80 : 56 }}>
        <SectionLabel>Platform features</SectionLabel>
        <Text
          style={{
            color: INK,
            fontSize: isDesktop ? 36 : 26,
            fontWeight: "900",
            letterSpacing: -0.5,
            marginBottom: 40,
            maxWidth: 560,
          }}
        >
          Everything your campus academic life needs
        </Text>

        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: isDesktop ? "row" : "column", gap: 16 }}>
            {/* Big feature card */}
            <View
              style={{
                flex: isDesktop ? 1.4 : 1,
                backgroundColor: NAVY_CARD,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: BORDER,
                overflow: "hidden",
              }}
            >
              <LinearGradient
                colors={[`${COBALT}40`, "transparent"]}
                style={{ padding: 28, flex: 1 }}
              >
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: `${COBALT_BRIGHT}22`,
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 20,
                    borderWidth: 1,
                    borderColor: `${COBALT_BRIGHT}33`,
                  }}
                >
                  <Compass size={24} color={COBALT_BRIGHT} strokeWidth={2.1} />
                </View>
                <Text style={{ color: INK, fontSize: 22, fontWeight: "800", marginBottom: 10 }}>
                  Campus Feed & Projects
                </Text>
                <Text style={{ color: TEXT_SEC, fontSize: 14, lineHeight: 22, marginBottom: 20 }}>
                  A real-time, department-aware feed of student builds, capstone teasers,
                  faculty announcements, and campus milestones.
                </Text>
                <View style={{ gap: 8 }}>
                  {["Department-scoped posts", "Real-time updates", "Rich media attachments"].map((f) => (
                    <FeaturePill key={f} label={f} color={JADE} />
                  ))}
                </View>
              </LinearGradient>
            </View>

            <View style={{ flex: 1, gap: 16 }}>
              {[
                { icon: BookOpen, color: GOLD, title: "Digital Thesis Repository", desc: "Archive, search, and browse peer-reviewed capstone and thesis papers by department and year." },
                { icon: MessageSquare, color: JADE, title: "Direct Messaging", desc: "Moderated, encrypted conversations with classmates, faculty advisers, and academic partners." },
              ].map(({ icon: Icon, color, title, desc }) => (
                <View
                  key={title}
                  style={{
                    flex: 1,
                    backgroundColor: NAVY_CARD,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: BORDER,
                    padding: 24,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 11,
                      backgroundColor: `${color}22`,
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: 14,
                      borderWidth: 1,
                      borderColor: `${color}33`,
                    }}
                  >
                    <Icon size={20} color={color} strokeWidth={2.1} />
                  </View>
                  <Text style={{ color: INK, fontSize: 17, fontWeight: "800", marginBottom: 6 }}>{title}</Text>
                  <Text style={{ color: TEXT_SEC, fontSize: 13, lineHeight: 20 }}>{desc}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={{ flexDirection: isDesktop ? "row" : "column", gap: 16 }}>
            {[
              { icon: Search, color: "#8B5CF6", title: "Search Everything", desc: "Find people, papers, posts, and projects across all departments with full-text search." },
              { icon: FileText, color: COBALT_LIGHT, title: "Announcements", desc: "Campus-wide and department-specific announcements from faculty and administration." },
              { icon: Users, color: GOLD, title: "Friend Network", desc: "Build your campus circle, follow classmates and faculty, see who is working on what." },
            ].map(({ icon: Icon, color, title, desc }) => (
              <View
                key={title}
                style={{
                  flex: 1,
                  backgroundColor: NAVY_CARD,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: BORDER,
                  padding: 24,
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 11,
                    backgroundColor: `${color}22`,
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 14,
                    borderWidth: 1,
                    borderColor: `${color}33`,
                  }}
                >
                  <Icon size={20} color={color} strokeWidth={2.1} />
                </View>
                <Text style={{ color: INK, fontSize: 16, fontWeight: "800", marginBottom: 6 }}>{title}</Text>
                <Text style={{ color: TEXT_SEC, fontSize: 13, lineHeight: 20 }}>{desc}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );

  // ─── Access Roles ─────────────────────────────────────────────────────────
  const AccessRoles = (
    <View style={{ backgroundColor: NAVY }}>
      <View style={{ ...W, paddingHorizontal: PX, paddingVertical: isDesktop ? 80 : 56 }}>
        <SectionLabel>Who can join</SectionLabel>
        <Text style={{ color: INK, fontSize: isDesktop ? 36 : 26, fontWeight: "900", letterSpacing: -0.5, marginBottom: 40 }}>
          Built for every member of the campus
        </Text>
        <View style={{ flexDirection: isDesktop ? "row" : "column", gap: 16 }}>
          {[
            {
              role: "Student", access: "Full", featured: true, color: COBALT_BRIGHT,
              desc: "Sign up with your @lccbonline.edu.ph Google account or student ID. Get verified instantly.",
              perks: ["Campus feed & messaging", "Post projects & theses", "Announcements & events", "Friend network"],
              cta: "Join as student",
            },
            {
              role: "Faculty", access: "Full", featured: false, color: JADE,
              desc: "Faculty and staff with an LCCB account get the same access plus department administration tools.",
              perks: ["All student features", "Department posting rights", "Student verification", "Announcements"],
              cta: "Faculty sign-in",
            },
            {
              role: "Guest", access: "Limited", featured: false, color: GOLD_DIM,
              desc: "External visitors can browse public campus content after a quick access request is approved.",
              perks: ["Browse public posts & theses", "Read announcements", "Request campus access", "No account needed initially"],
              cta: "Request guest access",
            },
          ].map(({ role, access, desc, perks, cta, color, featured }) => (
            <View
              key={role}
              style={{
                flex: 1,
                backgroundColor: featured ? `${COBALT}28` : NAVY_CARD,
                borderRadius: 16,
                borderWidth: featured ? 2 : 1,
                borderColor: featured ? `${COBALT_BRIGHT}55` : BORDER,
                padding: 28,
                gap: 16,
              }}
            >
              {featured && (
                <View style={{ alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: COBALT_BRIGHT }}>
                  <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800", letterSpacing: 0.5 }}>MOST COMMON</Text>
                </View>
              )}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: INK, fontSize: 20, fontWeight: "900" }}>{role}</Text>
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: `${color}18`, borderWidth: 1, borderColor: `${color}30` }}>
                  <Text style={{ color, fontSize: 11, fontWeight: "700" }}>{access} access</Text>
                </View>
              </View>
              <Text style={{ color: TEXT_SEC, fontSize: 13, lineHeight: 21 }}>{desc}</Text>
              <View style={{ gap: 8 }}>
                {perks.map((perk) => <FeaturePill key={perk} label={perk} color={color} />)}
              </View>
              <Pressable
                onPress={() => router.push("/(auth)/register")}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  backgroundColor: featured ? COBALT_BRIGHT : "transparent",
                  borderWidth: featured ? 0 : 1,
                  borderColor: color,
                  borderRadius: RADIUS.md,
                  paddingVertical: 13,
                  opacity: pressed ? 0.84 : 1,
                  marginTop: 4,
                })}
              >
                <Text style={{ color: featured ? "#fff" : color, fontWeight: "700", fontSize: 14 }}>{cta}</Text>
                <ArrowRight size={15} color={featured ? "#fff" : color} strokeWidth={2.5} />
              </Pressable>
            </View>
          ))}
        </View>
      </View>
    </View>
  );

  // ─── FAQ ──────────────────────────────────────────────────────────────────
  const FAQ_ITEMS = [
    { q: "Is LCCB Connect free?", a: "Yes — LCCB Connect is completely free for all La Consolacion College Bacolod students, faculty, and staff." },
    { q: "Do I need an LCCB email to sign up?", a: "LCCB students and faculty can sign in with their official @lccbonline.edu.ph Google account for instant verification. External visitors can apply for guest access." },
    { q: "Is my data secure?", a: "Yes. All data is transmitted over HTTPS, messages are encrypted, and the platform follows institutional data privacy guidelines." },
    { q: "What is the Android app status?", a: "The native Android APK is currently being built on GitHub and will be released soon. In the meantime, install LCCB Connect as a PWA from your mobile browser for the full app experience." },
  ];

  const Faq = (
    <View style={{ backgroundColor: NAVY_ALT }}>
      <View style={{ ...W, paddingHorizontal: PX, paddingVertical: isDesktop ? 80 : 56 }}>
        <SectionLabel>FAQ</SectionLabel>
        <Text style={{ color: INK, fontSize: isDesktop ? 36 : 26, fontWeight: "900", letterSpacing: -0.5, marginBottom: 40 }}>
          Frequently asked questions
        </Text>
        <View style={{ gap: 12, maxWidth: 720 }}>
          {FAQ_ITEMS.map((item, i) => {
            const isOpen = openFaq === i;
            const height = faqAnims[i].interpolate({ inputRange: [0, 1], outputRange: [0, 80] });
            return (
              <Pressable
                key={i}
                onPress={() => toggleFaq(i)}
                style={{
                  backgroundColor: NAVY_CARD,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: isOpen ? BORDER_COBALT : BORDER,
                  padding: 20,
                  gap: 12,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <Text style={{ color: INK, fontWeight: "700", fontSize: 15, flex: 1 }}>{item.q}</Text>
                  <Text
                    style={{
                      color: isOpen ? COBALT_BRIGHT : TEXT_MUTED,
                      fontSize: 20,
                      fontWeight: "300",
                      lineHeight: 20,
                      // @ts-ignore web
                      transition: "transform 0.2s ease",
                      transform: [{ rotate: isOpen ? "45deg" : "0deg" }],
                    }}
                  >
                    +
                  </Text>
                </View>
                {isOpen && (
                  <Text style={{ color: TEXT_SEC, fontSize: 14, lineHeight: 22 }}>{item.a}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );

  // ─── Final CTA ────────────────────────────────────────────────────────────
  const FinalCta = (
    <LinearGradient
      colors={["#061629", COBALT, "#0B2F78"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      <View
        style={{
          ...W,
          paddingHorizontal: PX,
          paddingVertical: isDesktop ? 96 : 72,
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: "rgba(255,255,255,0.1)",
            borderWidth: 2,
            borderColor: "rgba(255,255,255,0.18)",
            alignItems: "center",
            justifyContent: "center",
            padding: 6,
            marginBottom: 28,
          }}
        >
          <Image
            source={require("../../../assets/images/logo-seal.png")}
            style={{ width: "100%", height: "100%" }}
            resizeMode="contain"
          />
        </View>
        <Text
          style={{
            color: "#fff",
            fontSize: isDesktop ? 48 : 32,
            fontWeight: "900",
            letterSpacing: -1,
            textAlign: "center",
            marginBottom: 16,
          }}
        >
          Your campus.{" "}
          <Text style={{ color: GOLD }}>Connected.</Text>
        </Text>
        <Text
          style={{
            color: "rgba(255,255,255,0.72)",
            fontSize: isDesktop ? 18 : 15,
            lineHeight: 26,
            textAlign: "center",
            marginBottom: 40,
            maxWidth: 540,
          }}
        >
          Free for all LCCB students, faculty, and staff. Join thousands of campus peers
          already on LCCB Connect.
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>
          <Pressable
            onPress={() => router.push("/(auth)/register")}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: GOLD,
              paddingHorizontal: 28,
              paddingVertical: 16,
              borderRadius: RADIUS.md,
              opacity: pressed ? 0.88 : 1,
            })}
          >
            <Text style={{ color: "#0B1B33", fontWeight: "900", fontSize: 16 }}>Create free account</Text>
            <ArrowRight size={17} color="#0B1B33" strokeWidth={2.5} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/(auth)/login")}
            style={({ pressed }) => ({
              paddingHorizontal: 28,
              paddingVertical: 16,
              borderRadius: RADIUS.md,
              borderWidth: 1.5,
              borderColor: "rgba(255,255,255,0.3)",
              backgroundColor: pressed ? "rgba(255,255,255,0.08)" : "transparent",
            })}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>Sign in</Text>
          </Pressable>
        </View>
        <Text style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, marginTop: 28 }}>
          Available on iOS · Android · Desktop browsers
        </Text>
      </View>
    </LinearGradient>
  );

  // ─── Footer ───────────────────────────────────────────────────────────────
  const Footer = (
    <View style={{ backgroundColor: "#050D18", borderTopWidth: 1, borderTopColor: BORDER }}>
      <View style={{ ...W, paddingHorizontal: PX, paddingVertical: 40 }}>
        <View
          style={{
            flexDirection: isDesktop ? "row" : "column",
            justifyContent: "space-between",
            gap: isDesktop ? 0 : 32,
            marginBottom: 32,
          }}
        >
          <View style={{ maxWidth: 280 }}>
            <Text style={{ color: INK, fontWeight: "900", fontSize: 18, marginBottom: 8 }}>
              LCCB <Text style={{ color: COBALT_BRIGHT }}>CONNECT</Text>
            </Text>
            <Text style={{ color: TEXT_MUTED, fontSize: 13, lineHeight: 20 }}>
              The official academic network and digital thesis repository of La Consolacion College Bacolod. Established 1919.
            </Text>
          </View>
          {isDesktop && (
            <View style={{ flexDirection: "row", gap: 48 }}>
              {[
                { group: "Platform", links: ["Campus Feed", "Repository", "Messaging", "Notifications"] },
                { group: "Account", links: ["Sign in", "Create account", "Guest access", "Forgot password"] },
              ].map(({ group, links }) => (
                <View key={group} style={{ gap: 12 }}>
                  <Text style={{ color: INK, fontWeight: "700", fontSize: 13, marginBottom: 4 }}>{group}</Text>
                  {links.map((link) => (
                    <Text key={link} style={{ color: TEXT_MUTED, fontSize: 13 }}>{link}</Text>
                  ))}
                </View>
              ))}
            </View>
          )}
        </View>
        <View style={{ height: 1, backgroundColor: BORDER, marginBottom: 24 }} />
        <View
          style={{
            flexDirection: isTablet ? "row" : "column",
            alignItems: isTablet ? "center" : "flex-start",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Text style={{ color: TEXT_MUTED, fontSize: 12 }}>
            © {new Date().getFullYear()} La Consolacion College Bacolod. All rights reserved.
          </Text>
          <View style={{ flexDirection: "row", gap: 20 }}>
            {["Privacy", "Terms", "Contact"].map((item) => (
              <Text key={item} style={{ color: TEXT_MUTED, fontSize: 12 }}>{item}</Text>
            ))}
          </View>
        </View>
      </View>
    </View>
  );

  // ─── Compose ──────────────────────────────────────────────────────────────
  return (
    <View style={{ flex: 1, backgroundColor: NAVY, overflow: "hidden" }}>
      {Navbar}
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ width: "100%" }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false }
        )}
      >
        {Hero}
        <RevealSection>{AppShowcase}</RevealSection>
        <RevealSection>{DownloadSection}</RevealSection>
        <RevealSection>{HowItWorks}</RevealSection>
        <RevealSection>{Features}</RevealSection>
        <RevealSection>{AccessRoles}</RevealSection>
        <RevealSection>{Faq}</RevealSection>
        <RevealSection>{FinalCta}</RevealSection>
        {Footer}
      </Animated.ScrollView>
    </View>
  );
}
