import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Linking,
  Platform,
  StyleSheet,
  ActivityIndicator,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { ExternalLink, Globe } from "lucide-react-native";
import { useTheme } from "../contexts/ThemeContext";
import { RADIUS } from "../lib/tokens";

let NativeWebView: any = null;
if (Platform.OS !== "web") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    NativeWebView = require("react-native-webview").WebView;
  } catch {
    NativeWebView = null;
  }
}

export interface PreviewMetadata {
  url: string;
  title?: string | null;
  description?: string | null;
  image?: string | null;
  siteName?: string | null;
}

interface LiveWebPreviewCardProps {
  url: string;
  metadata?: PreviewMetadata | null;
  defaultEmbedded?: boolean;
  embedHeight?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Adaptive link / web-app preview card with a "website-inside-website"
 * interactive browser frame toggle.
 */
export default function LiveWebPreviewCard({
  url,
  metadata,
  embedHeight = 360,
  style,
}: LiveWebPreviewCardProps) {
  const { colors, isDark } = useTheme();
  const [frameLoading, setFrameLoading] = useState(true);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const targetUrl = metadata?.url || url;
  if (!targetUrl) return null;

  let displayHost = targetUrl;
  try {
    displayHost = new URL(targetUrl).host || targetUrl;
  } catch {
    displayHost = targetUrl;
  }

  const desktopScale = containerWidth > 0 ? containerWidth / 1920 : 0.36;
  const scaledHeight =
    Platform.OS !== "web"
      ? 400
      : containerWidth > 0
      ? Math.max(240, Math.round(1080 * desktopScale))
      : embedHeight;

  return (
    <View
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - containerWidth) > 2) {
          setContainerWidth(w);
        }
      }}
      onStartShouldSetResponder={() => true}
      {...(Platform.OS === "web" ? ({ onClick: (e: any) => e.stopPropagation() } as any) : {})}
      style={[
        styles.outer,
        {
          backgroundColor: colors.surfaceSunken,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {/* Mini Browser Chrome Header */}
      <View
        style={[
          styles.browserBar,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.dotsRow}>
          <View style={[styles.dot, { backgroundColor: "#EF4444" }]} />
          <View style={[styles.dot, { backgroundColor: "#F59E0B" }]} />
          <View style={[styles.dot, { backgroundColor: "#10B981" }]} />
        </View>

        <View
          style={[
            styles.urlPill,
            { backgroundColor: colors.surfaceSunken, borderColor: colors.border },
          ]}
        >
          <Globe size={11} color={colors.textTertiary} />
          <Text numberOfLines={1} style={[styles.urlText, { color: colors.textSecondary }]}>
            {displayHost}
          </Text>
        </View>

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            Linking.openURL(targetUrl);
          }}
          activeOpacity={0.8}
          accessibilityRole="link"
          accessibilityLabel="Open external website"
          style={[
            styles.iconBtn,
            { backgroundColor: colors.surfaceSunken, borderColor: colors.border },
          ]}
        >
          <ExternalLink size={13} color={colors.action} />
        </TouchableOpacity>
      </View>

      {/* Auto-embedded Desktop 1920x1080 Website Frame */}
      <View
        style={{
          width: "100%",
          height: scaledHeight,
          position: "relative",
          overflow: "hidden",
          backgroundColor: isDark ? "#0F172A" : "#FFFFFF",
        }}
      >
        {frameLoading && (
          <View style={styles.loaderOverlay}>
            <ActivityIndicator size="small" color={colors.brand} />
            <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 6 }}>
              Loading desktop preview…
            </Text>
          </View>
        )}
        {Platform.OS === "web" ? (
          <div
            style={{
              width: 1920,
              height: 1080,
              transform: `scale(${desktopScale})`,
              transformOrigin: "top left",
            }}
          >
            <iframe
              src={targetUrl}
              title={metadata?.title || displayHost}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              onLoad={() => setFrameLoading(false)}
              style={{
                width: 1920,
                height: 1080,
                border: "none",
                backgroundColor: isDark ? "#0F172A" : "#FFFFFF",
              }}
            />
          </div>
        ) : NativeWebView ? (
          <NativeWebView
            source={{ uri: targetUrl }}
            onLoadEnd={() => setFrameLoading(false)}
            nestedScrollEnabled={true}
            scrollEnabled={true}
            scalesPageToFit={true}
            showsVerticalScrollIndicator={true}
            style={{ flex: 1, width: "100%", height: "100%" }}
          />
        ) : (
          <View style={styles.fallbackBox}>
            <Text style={{ fontSize: 12.5, color: colors.textSecondary }}>
              Inline web preview is unavailable on this device.
            </Text>
            <TouchableOpacity
              onPress={() => Linking.openURL(targetUrl)}
              style={[styles.barBtn, { backgroundColor: colors.brandSolid, borderColor: colors.brandSolid, marginTop: 8 }]}
            >
              <ExternalLink size={12} color="#FFFFFF" />
              <Text style={[styles.barBtnText, { color: "#FFFFFF" }]}>Open Website</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  browserBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  urlPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  urlText: {
    fontSize: 11.5,
    fontWeight: "500",
    flex: 1,
  },
  barBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  barBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  iconBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loaderOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 28,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  fallbackBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  embedHintBar: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderTopWidth: 1,
  },
});
