import React, { useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  useWindowDimensions,
  Linking,
} from "react-native";
import {
  FileText,
  Eye,
  ExternalLink,
  MessageCircle,
  PanelLeft,
  ZoomIn,
  ZoomOut,
} from "lucide-react-native";
import { useRouter } from "expo-router";
import { safeBack } from "../../lib/navigation";
import { AppImage } from "../AppImage";
import { resolveFileUrl } from "../../lib/files";
import { useTheme } from "../../contexts/ThemeContext";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { useFloatingChat } from "../../contexts/FloatingChatContext";
import { openConversation } from "../../lib/messages";
import type { PostAttachment } from "../../types";
import { RADIUS } from "../../lib/tokens";

let NativeWebView: any = null;
if (Platform.OS !== "web") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    NativeWebView = require("react-native-webview").WebView;
  } catch {
    NativeWebView = null;
  }
}

interface InlineDocumentViewerProps {
  attachment: PostAttachment;
  postId?: string | number;
  authorId?: string;
  authorName?: string;
  authorAvatarUrl?: string;
  isOwner?: boolean;
  mode: "card" | "expanded" | "fullscreen";
  onOpenFullscreen?: () => void;
  onCloseParent?: () => void;
}

function formatSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function InlineDocumentViewer({
  attachment,
  authorId,
  authorName,
  authorAvatarUrl,
  isOwner = false,
  mode,
  onOpenFullscreen,
  onCloseParent,
}: InlineDocumentViewerProps) {
  const { colors, isDark } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const { openChat } = useFloatingChat();
  const { width, height } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 768;

  const [showSidebar, setShowSidebar] = useState(isDesktop);
  const [activePage, setActivePage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const mainScrollRef = useRef<any>(null);
  const pageOffsetsRef = useRef<Record<number, number>>({});

  const fileName = attachment.file_name || "Document";
  const mime = (attachment.mime_type || "").toLowerCase();
  const isPdf = mime.includes("pdf") || fileName.toLowerCase().endsWith(".pdf");
  const sizeText = formatSize(attachment.size_bytes);
  const extLabel = (fileName.split(".").pop() || "DOC").toUpperCase().slice(0, 5);

  const previewKeys = Array.isArray(attachment.preview_keys) ? attachment.preview_keys : [];
  const pageCount = attachment.page_count ?? (previewKeys.length > 0 ? previewKeys.length : null);
  const fullUrl = resolveFileUrl(attachment.url || attachment.storage_key) || "";
  const viewerRole = String(profile?.role || "").toLowerCase();
  const isFacultyOrAdmin =
    viewerRole === "admin" ||
    viewerRole === "superadmin" ||
    (viewerRole === "faculty" && profile?.verification_status === "verified");
  const hasFullAccess = isOwner || isFacultyOrAdmin;

  const handleMessageOwner = async () => {
    if (!profile?.id || profile?.role === "guest") {
      showToast({ message: "Please sign in with your institutional account to message the owner.", tone: "info" });
      return;
    }
    if (!authorId) {
      showToast({ message: "Owner profile unavailable.", tone: "info" });
      return;
    }
    const requestDraft = `Hi ${authorName || "there"}, I'd like to request the full file: ${fileName}`;
    if (isDesktop) {
      openChat({
        peerId: authorId,
        peerName: authorName || "Owner",
        avatarUrl: authorAvatarUrl,
        initialDraft: requestDraft,
      });
      onCloseParent?.();
      if (mode === "expanded") {
        safeBack("/(tabs)");
      }
      return;
    }
    try {
      const conv = await openConversation(authorId);
      onCloseParent?.();
      router.push(`/(tabs)/messages?id=${conv.id}`);
    } catch {
      onCloseParent?.();
      router.push(`/profile/${authorId}`);
    }
  };

  // ── 1. FEED CARD MODE: Compact top-of-Page-1 preview ──
  if (mode === "card") {
    const page1Url = previewKeys[0] ? resolveFileUrl(previewKeys[0]) : null;
    return (
      <TouchableOpacity
        onPress={(e) => {
          e.stopPropagation?.();
          onOpenFullscreen?.();
        }}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Preview ${fileName}`}
        style={[
          styles.cardWrap,
          { backgroundColor: colors.surfaceSunken, borderColor: colors.border },
        ]}
      >
        {page1Url ? (
          <View
            style={[
              styles.cardThumbWrap,
              { height: isDesktop ? 230 : 185, backgroundColor: "#FFFFFF" },
            ]}
          >
            <AppImage
              source={{ uri: page1Url }}
              style={styles.cardThumb}
              contentFit="cover"
              contentPosition="top"
            />
            <View style={styles.cardBadgeRow}>
              <View style={styles.cardBadge}>
                <Text style={styles.cardBadgeText}>
                  {pageCount ? `${pageCount} pages` : "PDF Preview"}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={[styles.coverRow, { borderBottomColor: colors.divider }]}>
            <View style={[styles.extBadge, { backgroundColor: colors.brandWash }]}>
              <FileText size={20} color={colors.brand} />
              <Text style={[styles.extText, { color: colors.brand }]}>{extLabel}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.cardFileName, { color: colors.textPrimary }]}>
                {fileName}
              </Text>
              <Text style={[styles.cardMeta, { color: colors.textTertiary }]}>
                {sizeText ? `${sizeText} · ` : ""}
                {hasFullAccess ? "Your document" : "Tap to view or message owner"}
              </Text>
            </View>
            <Eye size={16} color={colors.action} />
          </View>
        )}

        {page1Url && (
          <View style={styles.cardFooter}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.cardFileName, { color: colors.textPrimary }]}>
                {fileName}
              </Text>
              <Text style={[styles.cardMeta, { color: colors.textTertiary }]}>
                {sizeText ? `${sizeText} · ` : ""}
                {hasFullAccess ? "Click to open full PDF" : "Pages 1–3 preview · Tap to read or message owner"}
              </Text>
            </View>
            <Eye size={16} color={colors.action} />
          </View>
        )}
      </TouchableOpacity>
    );
  }

  // ── 2. EXPANDED / FULLSCREEN PDF WEB READER ──
  const viewerHeight =
    mode === "fullscreen"
      ? Math.max(460, height - 120)
      : isDesktop
      ? 540
      : 420;

  const totalPreviewPages = previewKeys.length || pageCount || 1;
  const pageWidth = Math.min(Math.round(700 * zoom), isDesktop ? width - (showSidebar ? 260 : 100) : width - 48);

  const jumpToPage = (pageNum: number) => {
    setActivePage(pageNum);
    const y = pageOffsetsRef.current[pageNum];
    if (typeof y === "number" && mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ y: Math.max(0, y - 16), animated: true });
    }
  };

  return (
    <View
      style={[
        styles.expandedWrap,
        { flex: 1 },
        { borderColor: colors.border, backgroundColor: "#1E2025" },
      ]}
    >
      {/* PDF Web Reader Top Toolbar */}
      <View style={[styles.readerToolbar, !isDesktop && { flexWrap: "wrap", gap: 6 }]}>
        <View style={[styles.toolbarGroup, { flex: 1, minWidth: 120 }]}>
          {previewKeys.length > 0 && isDesktop && (
            <TouchableOpacity
              onPress={() => setShowSidebar((v) => !v)}
              style={styles.toolbarBtn}
              accessibilityLabel="Toggle page thumbnails"
            >
              <PanelLeft size={16} color="#E2E8F0" />
            </TouchableOpacity>
          )}
          <Text numberOfLines={1} style={[styles.toolbarTitle, !isDesktop && { maxWidth: 160 }]}>
            {fileName}
          </Text>
        </View>

        {previewKeys.length > 0 && !hasFullAccess && (
          <View style={styles.toolbarGroup}>
            <View style={styles.pagePill}>
              <Text style={styles.pagePillText}>
                {activePage} / {totalPreviewPages}
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
              style={styles.toolbarBtn}
              accessibilityLabel="Zoom out"
            >
              <ZoomOut size={15} color="#E2E8F0" />
            </TouchableOpacity>
            <Text style={styles.zoomText}>{Math.round(zoom * 100)}%</Text>
            <TouchableOpacity
              onPress={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
              style={styles.toolbarBtn}
              accessibilityLabel="Zoom in"
            >
              <ZoomIn size={15} color="#E2E8F0" />
            </TouchableOpacity>
          </View>
        )}

        {isDesktop && !hasFullAccess && authorId && (
          <View style={styles.toolbarGroup}>
            <TouchableOpacity
              onPress={handleMessageOwner}
              style={[styles.ctaBtn, { backgroundColor: colors.brandSolid }]}
            >
              <MessageCircle size={13} color="#FFFFFF" />
              <Text style={styles.ctaBtnText}>Message Owner</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {hasFullAccess && fullUrl ? (
        isPdf ? (
          Platform.OS === "web" ? (
            <View style={{ width: "100%", height: viewerHeight, flex: mode === "fullscreen" ? 1 : undefined }}>
              <iframe
                src={fullUrl}
                title={fileName}
                style={{
                  width: "100%",
                  height: "100%",
                  border: "none",
                  backgroundColor: isDark ? "#0F172A" : "#F8FAFC",
                }}
              />
            </View>
          ) : NativeWebView ? (
            <View style={{ width: "100%", height: viewerHeight, flex: mode === "fullscreen" ? 1 : undefined }}>
              <NativeWebView
                source={{
                  uri:
                    Platform.OS === "android"
                      ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(fullUrl)}`
                      : fullUrl,
                }}
                style={{ flex: 1 }}
              />
            </View>
          ) : (
            <View style={styles.centerBox}>
              <TouchableOpacity
                onPress={() => Linking.openURL(fullUrl)}
                style={[styles.ctaBtn, { backgroundColor: colors.brandSolid }]}
              >
                <ExternalLink size={15} color="#FFFFFF" />
                <Text style={styles.ctaBtnText}>Open Full PDF</Text>
              </TouchableOpacity>
            </View>
          )
        ) : (
          <View style={styles.centerBox}>
            <FileText size={32} color={colors.brand} />
            <Text style={[styles.lockTitle, { color: "#F8FAFC" }]}>{fileName}</Text>
            <TouchableOpacity
              onPress={() => Linking.openURL(fullUrl)}
              style={[styles.ctaBtn, { backgroundColor: colors.brandSolid }]}
            >
              <ExternalLink size={15} color="#FFFFFF" />
              <Text style={styles.ctaBtnText}>Open Document</Text>
            </TouchableOpacity>
          </View>
        )
      ) : (
        /* PDF Web Reader Body: Thumbnail Sidebar + Scrollable A4 Pages (1-3 clear, 4+ blurred) */
        <View style={[styles.readerSplit, { flex: 1 }]}>
          {previewKeys.length > 0 && showSidebar && isDesktop && (
            <ScrollView style={styles.thumbSidebar} contentContainerStyle={styles.thumbSidebarContent}>
              {previewKeys.map((k, idx) => {
                const uri = resolveFileUrl(k);
                if (!uri) return null;
                const pageNum = idx + 1;
                const isActive = activePage === pageNum;
                return (
                  <TouchableOpacity
                    key={`thumb-${k}`}
                    onPress={() => jumpToPage(pageNum)}
                    activeOpacity={0.85}
                    style={styles.thumbItem}
                  >
                    <View
                      style={[
                        styles.thumbBox,
                        isActive && { borderColor: "#60A5FA", borderWidth: 2 },
                      ]}
                    >
                      <AppImage source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
                    </View>
                    <Text style={[styles.thumbLabel, isActive && { color: "#60A5FA", fontWeight: "700" }]}>
                      {pageNum}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <ScrollView
            ref={mainScrollRef}
            style={{ flex: 1, backgroundColor: "#262932" }}
            contentContainerStyle={styles.canvasContent}
          >
            {previewKeys.length > 0 ? (
              previewKeys.map((k, idx) => {
                const uri = resolveFileUrl(k);
                if (!uri) return null;
                const pageNum = idx + 1;
                const isClearPage = pageNum <= 3;
                return (
                  <View
                    key={k}
                    onLayout={(e) => {
                      pageOffsetsRef.current[pageNum] = e.nativeEvent.layout.y;
                    }}
                    style={[
                      styles.a4PageCard,
                      {
                        width: pageWidth,
                        aspectRatio: 0.707,
                      },
                    ]}
                  >
                    <AppImage
                      source={{ uri }}
                      style={styles.previewPageImg}
                      contentFit="contain"
                    />
                    <View style={styles.pageTag}>
                      <Text style={styles.pageTagText}>
                        {isClearPage ? `Page ${pageNum} · Preview` : `Page ${pageNum} · Blurred`}
                      </Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <View style={styles.noPreviewBox}>
                <FileText size={32} color="#94A3B8" />
                <Text style={[styles.lockTitle, { color: "#F8FAFC" }]}>
                  {fileName} ({extLabel})
                </Text>
                <Text style={[styles.lockSub, { color: "#94A3B8", textAlign: "center" }]}>
                  Preview unavailable for this file format. Message the owner for the full document.
                </Text>
              </View>
            )}

            {!hasFullAccess && authorId && (
              <View style={styles.canvasFooter}>
                {previewKeys.length > 0 ? (
                  <Text style={styles.canvasFooterText}>
                    Showing pages 1–3 clearly. Remaining pages are blurred — message {authorName || "the owner"} for the full copy.
                  </Text>
                ) : null}
                {!isDesktop && (
                  <TouchableOpacity
                    onPress={handleMessageOwner}
                    style={[styles.ctaBtn, { backgroundColor: colors.brandSolid, marginTop: 10, alignSelf: "center" }]}
                  >
                    <MessageCircle size={14} color="#FFFFFF" />
                    <Text style={styles.ctaBtnText}>Message Owner</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardThumbWrap: {
    width: "100%",
    overflow: "hidden",
    position: "relative",
  },
  cardThumb: {
    width: "100%",
    height: "100%",
  },
  cardBadgeRow: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    gap: 6,
  },
  cardBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(15, 23, 42, 0.78)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cardBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
  },
  coverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  extBadge: {
    width: 48,
    height: 52,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  extText: { fontSize: 9, fontWeight: "800" },
  cardFileName: { fontSize: 13.5, fontWeight: "700" },
  cardMeta: { fontSize: 11.5, marginTop: 2 },
  expandedWrap: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  readerToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#181A20",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  toolbarGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  toolbarBtn: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  toolbarTitle: {
    color: "#F1F5F9",
    fontSize: 13,
    fontWeight: "600",
    maxWidth: 220,
  },
  pagePill: {
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pagePillText: {
    color: "#E2E8F0",
    fontSize: 12,
    fontWeight: "600",
  },
  zoomText: {
    color: "#CBD5E1",
    fontSize: 12,
    fontWeight: "600",
    minWidth: 38,
    textAlign: "center",
  },
  readerSplit: {
    flexDirection: "row",
  },
  thumbSidebar: {
    width: 148,
    maxWidth: 148,
    backgroundColor: "#1C1F26",
    borderRightWidth: 1,
    borderRightColor: "rgba(255,255,255,0.08)",
  },
  thumbSidebarContent: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
    alignItems: "center",
  },
  thumbItem: {
    alignItems: "center",
    gap: 5,
  },
  thumbBox: {
    width: 92,
    aspectRatio: 0.707,
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    overflow: "hidden",
  },
  thumbLabel: {
    color: "#94A3B8",
    fontSize: 11,
  },
  canvasContent: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 18,
  },
  a4PageCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    overflow: "hidden",
    position: "relative",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  previewPageImg: {
    width: "100%",
    height: "100%",
  },
  pageTag: {
    position: "absolute",
    bottom: 10,
    left: 10,
    backgroundColor: "rgba(15, 23, 42, 0.8)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pageTagText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  centerBox: { padding: 36, alignItems: "center", justifyContent: "center", gap: 10 },
  noPreviewBox: { padding: 36, alignItems: "center", gap: 8 },
  lockTitle: { fontSize: 14, fontWeight: "700" },
  lockSub: { fontSize: 12.5, marginTop: 2 },
  canvasFooter: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },
  canvasFooterText: {
    color: "#CBD5E1",
    fontSize: 12,
    textAlign: "center",
  },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
  },
  ctaBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
});
