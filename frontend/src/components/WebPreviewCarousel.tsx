import React, { useMemo, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import LiveWebPreviewCard, { type PreviewMetadata } from "./LiveWebPreviewCard";
import { useTheme } from "../contexts/ThemeContext";
import { RADIUS } from "../lib/tokens";

interface WebPreviewCarouselProps {
  primaryUrl?: string | null;
  liveUrl?: string | null;
  metadata?: (PreviewMetadata & { links?: string[] }) | null;
  embedHeight?: number;
  style?: StyleProp<ViewStyle>;
}

export function extractPostLinks(
  primaryUrl?: string | null,
  liveUrl?: string | null,
  metadata?: (PreviewMetadata & { links?: string[] }) | null
): string[] {
  const raw: string[] = [];
  if (Array.isArray(metadata?.links)) {
    for (const u of metadata.links) {
      if (typeof u === "string" && u.trim()) raw.push(u.trim());
    }
  }
  if (liveUrl && liveUrl.trim()) raw.push(liveUrl.trim());
  if (metadata?.url && metadata.url.trim()) raw.push(metadata.url.trim());
  if (primaryUrl && primaryUrl.trim()) raw.push(primaryUrl.trim());

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const u of raw) {
    if (!seen.has(u)) {
      seen.add(u);
      unique.push(u);
    }
    if (unique.length >= 5) break;
  }
  return unique;
}

export default function WebPreviewCarousel({
  primaryUrl,
  liveUrl,
  metadata,
  embedHeight,
  style,
}: WebPreviewCarouselProps) {
  const { colors } = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);

  const links = useMemo(
    () => extractPostLinks(primaryUrl, liveUrl, metadata),
    [primaryUrl, liveUrl, metadata]
  );

  if (links.length === 0) return null;

  const safeIndex = Math.min(activeIndex, links.length - 1);
  const currentUrl = links[safeIndex];

  if (links.length === 1) {
    return (
      <LiveWebPreviewCard
        url={currentUrl}
        metadata={metadata}
        embedHeight={embedHeight}
        style={style}
      />
    );
  }

  return (
    <View style={style}>
      <LiveWebPreviewCard
        key={currentUrl}
        url={currentUrl}
        metadata={safeIndex === 0 ? metadata : { url: currentUrl }}
        embedHeight={embedHeight}
      />

      <View
        style={[
          styles.controlsBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            setActiveIndex((prev) => (prev > 0 ? prev - 1 : links.length - 1));
          }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Previous website preview"
          style={[styles.navBtn, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
        >
          <ChevronLeft size={15} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.dotsWrap}>
          {links.map((link, idx) => (
            <TouchableOpacity
              key={`${link}-${idx}`}
              onPress={(e) => {
                e.stopPropagation?.();
                setActiveIndex(idx);
              }}
              hitSlop={6}
              accessibilityLabel={`Show link ${idx + 1} of ${links.length}`}
            >
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: idx === safeIndex ? colors.brand : colors.border,
                    width: idx === safeIndex ? 16 : 6,
                  },
                ]}
              />
            </TouchableOpacity>
          ))}
          <Text style={[styles.counterText, { color: colors.textTertiary }]}>
            {safeIndex + 1}/{links.length}
          </Text>
        </View>

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            setActiveIndex((prev) => (prev < links.length - 1 ? prev + 1 : 0));
          }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Next website preview"
          style={[styles.navBtn, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
        >
          <ChevronRight size={15} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controlsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dotsWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  counterText: {
    fontSize: 11,
    fontWeight: "600",
    marginLeft: 4,
  },
});
