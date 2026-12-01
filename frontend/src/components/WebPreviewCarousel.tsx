import React, { useEffect, useMemo, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import LiveWebPreviewCard, { type PreviewMetadata } from "./LiveWebPreviewCard";
import InlineDocumentViewer from "./files/InlineDocumentViewer";
import FilePreviewModal, { type FilePreviewItem } from "./files/FilePreviewModal";
import { AppImage } from "./AppImage";
import { resolveFileUrl } from "../lib/files";
import { useTheme } from "../contexts/ThemeContext";
import { RADIUS } from "../lib/tokens";
import type { PostAttachment } from "../types";

export type PreviewSlide =
  | { kind: "image"; id: string; uri: string }
  | { kind: "link"; id: string; url: string; index: number }
  | { kind: "doc"; id: string; attachment: PostAttachment };

export function getDocSlideId(att: PostAttachment, idx: number): string {
  return `doc-${att.id || att.storage_key || idx}`;
}

export function isPreviewableAttachment(att: PostAttachment): boolean {
  const mime = (att.mime_type || "").toLowerCase();
  if (mime.startsWith("image/")) return false;
  if (Array.isArray(att.preview_keys) && att.preview_keys.length > 0) return true;
  if (
    mime.includes("pdf") ||
    mime.includes("word") ||
    mime.includes("document") ||
    mime.includes("presentation") ||
    mime.includes("powerpoint") ||
    mime.includes("spreadsheet") ||
    mime.includes("excel") ||
    mime.startsWith("text/")
  ) {
    return true;
  }
  const name = (att.file_name || "").toLowerCase();
  return /\.(pdf|docx?|pptx?|xlsx?|odt|rtf|txt|md|csv|json)$/.test(name);
}

interface WebPreviewCarouselProps {
  primaryUrl?: string | null;
  liveUrl?: string | null;
  metadata?: (PreviewMetadata & { links?: string[] }) | null;
  images?: string[] | null;
  attachments?: PostAttachment[] | null;
  postId?: string | number;
  authorId?: string;
  authorName?: string;
  authorAvatarUrl?: string;
  isOwner?: boolean;
  viewerMode?: "card" | "expanded";
  initialSlideKey?: string | null;
  embedHeight?: number;
  style?: StyleProp<ViewStyle>;
}

function normalizeLinkKey(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return rawUrl.trim().replace(/\/+$/, "").toLowerCase();
  }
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
    const key = normalizeLinkKey(u);
    if (!seen.has(key)) {
      seen.add(key);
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
  images,
  attachments,
  postId,
  authorId,
  authorName,
  authorAvatarUrl,
  isOwner = false,
  viewerMode = "card",
  initialSlideKey,
  embedHeight,
  style,
}: WebPreviewCarouselProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const [previewDoc, setPreviewDoc] = useState<FilePreviewItem | null>(null);

  const links = useMemo(
    () => extractPostLinks(primaryUrl, liveUrl, metadata),
    [primaryUrl, liveUrl, metadata]
  );

  const docs = useMemo(
    () => (Array.isArray(attachments) ? attachments.filter(isPreviewableAttachment) : []),
    [attachments]
  );

  const slides: PreviewSlide[] = useMemo(() => {
    const out: PreviewSlide[] = [];
    if (Array.isArray(images)) {
      images.forEach((raw, idx) => {
        const uri = resolveFileUrl(raw) || raw;
        if (uri) out.push({ kind: "image", id: `img-${idx}`, uri });
      });
    }
    links.forEach((url, idx) => {
      out.push({ kind: "link", id: `link-${idx}`, url, index: idx });
    });
    docs.forEach((attachment, idx) => {
      out.push({ kind: "doc", id: getDocSlideId(attachment, idx), attachment });
    });
    return out;
  }, [images, links, docs]);

  const [activeIndex, setActiveIndex] = useState(() => {
    if (!initialSlideKey) return 0;
    const found = slides.findIndex((s) => s.id === initialSlideKey);
    return found >= 0 ? found : 0;
  });

  useEffect(() => {
    if (!initialSlideKey || slides.length === 0) return;
    const found = slides.findIndex((s) => s.id === initialSlideKey);
    if (found >= 0) setActiveIndex(found);
  }, [initialSlideKey, slides]);

  if (slides.length === 0) return null;

  const safeIndex = Math.min(activeIndex, slides.length - 1);
  const currentSlide = slides[safeIndex];

  const renderSlide = (slide: PreviewSlide) => {
    if (slide.kind === "image") {
      return (
        <View style={[styles.imageSlideWrap, viewerMode === "expanded" && { flex: 1 }]}>
          <AppImage
            source={slide.uri}
            style={{ width: "100%", height: embedHeight || 460 }}
            contentFit="contain"
          />
        </View>
      );
    }
    if (slide.kind === "link") {
      return (
        <LiveWebPreviewCard
          key={slide.url}
          url={slide.url}
          metadata={slide.index === 0 ? metadata : { url: slide.url }}
          embedHeight={embedHeight}
        />
      );
    }
    const doc = slide.attachment;
    return (
      <InlineDocumentViewer
        key={slide.id}
        attachment={doc}
        postId={postId}
        authorId={authorId}
        authorName={authorName}
        authorAvatarUrl={authorAvatarUrl}
        isOwner={isOwner}
        mode={viewerMode}
        onOpenFullscreen={() => {
          if (postId && viewerMode === "card") {
            router.push({
              pathname: "/post/[id]",
              params: { id: String(postId), slide: slide.id },
            });
            return;
          }
          setPreviewDoc({
            url: doc.url,
            storage_key: doc.storage_key,
            file_name: doc.file_name,
            mime_type: doc.mime_type,
            size_bytes: doc.size_bytes,
            preview_keys: doc.preview_keys,
            page_count: doc.page_count,
          });
        }}
      />
    );
  };

  const modalNode = (
    <FilePreviewModal
      visible={Boolean(previewDoc)}
      file={previewDoc}
      postId={postId}
      authorId={authorId}
      authorName={authorName}
      authorAvatarUrl={authorAvatarUrl}
      isOwner={isOwner}
      onClose={() => setPreviewDoc(null)}
    />
  );

  if (slides.length === 1) {
    return (
      <View style={[viewerMode === "expanded" && currentSlide.kind === "doc" && { flex: 1 }, style]}>
        {renderSlide(currentSlide)}
        {modalNode}
      </View>
    );
  }

  return (
    <View style={[viewerMode === "expanded" && (currentSlide.kind === "doc" || currentSlide.kind === "image") && { flex: 1 }, style]}>
      {renderSlide(currentSlide)}

      <View
        style={[
          styles.controlsBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            setActiveIndex((prev) => (prev > 0 ? prev - 1 : slides.length - 1));
          }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Previous preview"
          style={[styles.navBtn, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
        >
          <ChevronLeft size={15} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.dotsWrap}>
          {slides.map((slide, idx) => (
            <TouchableOpacity
              key={`${slide.id}-${idx}`}
              onPress={(e) => {
                e.stopPropagation?.();
                setActiveIndex(idx);
              }}
              hitSlop={6}
              accessibilityLabel={`Show preview ${idx + 1} of ${slides.length}`}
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
            {safeIndex + 1}/{slides.length}
          </Text>
        </View>

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            setActiveIndex((prev) => (prev < slides.length - 1 ? prev + 1 : 0));
          }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Next preview"
          style={[styles.navBtn, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
        >
          <ChevronRight size={15} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>
      {modalNode}
    </View>
  );
}

const styles = StyleSheet.create({
  imageSlideWrap: {
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.lg,
    overflow: "hidden",
  },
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
