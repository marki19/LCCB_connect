import React, { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import { X, Archive, RotateCcw, FileText, Camera } from "lucide-react-native";
import { AppImage } from "../AppImage";
import { useTheme } from "../../contexts/ThemeContext";
import { useToast } from "../../contexts/ToastContext";
import { apiFetch } from "../../lib/api";
import { resolveFileUrl } from "../../lib/files";
import { RADIUS, SPACE } from "../../lib/tokens";

type ArchiveCategory = "all" | "posts" | "snaps";

interface ProfileArchivesModalProps {
  visible: boolean;
  onClose: () => void;
  onRestored?: () => void;
}

export default function ProfileArchivesModal({
  visible,
  onClose,
  onRestored,
}: ProfileArchivesModalProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 768;

  const [category, setCategory] = useState<ArchiveCategory>("all");
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [archivedPosts, setArchivedPosts] = useState<any[]>([]);
  const [archivedSnaps, setArchivedSnaps] = useState<any[]>([]);

  const loadArchives = async () => {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        apiFetch("/posts/archived"),
        apiFetch("/snaps/archived"),
      ]);
      if (pRes.ok) {
        const pData = await pRes.json();
        setArchivedPosts(Array.isArray(pData?.posts) ? pData.posts : []);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setArchivedSnaps(Array.isArray(sData?.snaps) ? sData.snaps : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      void loadArchives();
    }
  }, [visible]);

  if (!visible) return null;

  const handleRestore = async (kind: "post" | "snap", id: string) => {
    setRestoringId(id);
    try {
      const endpoint = kind === "post" ? `/posts/${id}/restore` : `/snaps/${id}/restore`;
      const res = await apiFetch(endpoint, { method: "POST" });
      if (!res.ok) throw new Error("Failed to restore item");
      if (kind === "post") {
        setArchivedPosts((prev) => prev.filter((p) => String(p.id) !== id));
      } else {
        setArchivedSnaps((prev) => prev.filter((s) => String(s.id) !== id));
      }
      showToast({ message: `${kind === "post" ? "Post" : "Snap"} restored.`, tone: "success" });
      onRestored?.();
    } catch (e: any) {
      showToast({ message: e?.message || "Could not restore item.", tone: "error" });
    } finally {
      setRestoringId(null);
    }
  };

  const items = [
    ...(category === "all" || category === "posts"
      ? archivedPosts.map((p) => ({
          kind: "post" as const,
          id: String(p.id),
          title: p.title || p.content || "Deleted post",
          date: p.deleted_at || p.created_at,
          thumb: p.image_urls?.[0] || p.image_url,
        }))
      : []),
    ...(category === "all" || category === "snaps"
      ? archivedSnaps.map((s) => ({
          kind: "snap" as const,
          id: String(s.id),
          title: s.caption || "Archived Quick Snap",
          date: s.expires_at || s.created_at,
          thumb: s.media_key,
        }))
      : []),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              maxWidth: isDesktop ? 640 : "94%",
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Archive size={18} color={colors.brand} />
              <Text style={[styles.title, { color: colors.textPrimary }]}>Archives</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close archives">
              <X size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Category filter pills */}
          <View style={[styles.filterRow, { borderBottomColor: colors.divider }]}>
            {(
              [
                { key: "all", label: "All" },
                { key: "posts", label: "Deleted Posts" },
                { key: "snaps", label: "Snaps" },
              ] as const
            ).map((pill) => {
              const active = category === pill.key;
              return (
                <TouchableOpacity
                  key={pill.key}
                  onPress={() => setCategory(pill.key)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? colors.brandSolid : colors.surfaceSunken,
                      borderColor: active ? colors.brandSolid : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.pillText, { color: active ? "#FFFFFF" : colors.textSecondary }]}>
                    {pill.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={styles.list}>
            {loading ? (
              <View style={{ padding: 32, alignItems: "center" }}>
                <ActivityIndicator size="large" color={colors.brand} />
              </View>
            ) : items.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textTertiary }]}>
                No archived items in this category.
              </Text>
            ) : (
              items.map((item) => (
                <View
                  key={`${item.kind}-${item.id}`}
                  style={[
                    styles.row,
                    { backgroundColor: colors.surfaceSunken, borderColor: colors.border },
                  ]}
                >
                  {item.thumb ? (
                    <AppImage
                      source={{ uri: resolveFileUrl(item.thumb) || item.thumb }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={[styles.iconBox, { backgroundColor: colors.surface }]}>
                      {item.kind === "snap" ? (
                        <Camera size={18} color={colors.brand} />
                      ) : (
                        <FileText size={18} color={colors.textTertiary} />
                      )}
                    </View>
                  )}

                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={2} style={[styles.rowTitle, { color: colors.textPrimary }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.rowMeta, { color: colors.textTertiary }]}>
                      {item.kind === "snap" ? "Quick Snap" : "Post"} ·{" "}
                      {item.date ? new Date(item.date).toLocaleDateString() : ""}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => void handleRestore(item.kind, item.id)}
                    disabled={restoringId === item.id}
                    style={[styles.restoreBtn, { backgroundColor: colors.brandWash }]}
                  >
                    <RotateCcw size={13} color={colors.brand} />
                    <Text style={[styles.restoreText, { color: colors.brand }]}>
                      {restoringId === item.id ? "..." : "Restore"}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACE.x4,
  },
  card: {
    width: "100%",
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: SPACE.x4,
    borderBottomWidth: 1,
  },
  title: { fontSize: 17, fontWeight: "700" },
  closeBtn: { padding: 6 },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: SPACE.x4,
    paddingVertical: SPACE.x3,
    borderBottomWidth: 1,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: { fontSize: 12.5, fontWeight: "600" },
  list: { padding: SPACE.x4, gap: 10 },
  empty: { padding: 28, textAlign: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  thumb: { width: 48, height: 48, borderRadius: 8 },
  iconBox: { width: 48, height: 48, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 13.5, fontWeight: "600" },
  rowMeta: { fontSize: 11.5, marginTop: 2 },
  restoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  restoreText: { fontSize: 12, fontWeight: "700" },
});
