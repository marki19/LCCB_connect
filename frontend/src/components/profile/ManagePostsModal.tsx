import React, { useMemo, useState } from "react";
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
import { X, CheckSquare, Square, EyeOff, Trash2, FileText, Image as ImageIcon } from "lucide-react-native";
import { AppImage } from "../AppImage";
import { useTheme } from "../../contexts/ThemeContext";
import { useToast } from "../../contexts/ToastContext";
import { deletePost, updatePost } from "../../lib/api";
import { resolveFileUrl } from "../../lib/files";
import { RADIUS, SPACE } from "../../lib/tokens";

interface ManagePostsModalProps {
  visible: boolean;
  posts: any[];
  onClose: () => void;
  onPostsUpdated: (removedIds: string[], hiddenIds: string[]) => void;
}

export default function ManagePostsModal({
  visible,
  posts,
  onClose,
  onPostsUpdated,
}: ManagePostsModalProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 768;

  const manageablePosts = useMemo(
    () => posts.filter((p) => p.kind !== "repost"),
    [posts]
  );

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === manageablePosts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(manageablePosts.map((p) => String(p.id))));
    }
  };

  const handleBulkHide = async () => {
    if (selectedIds.size === 0 || busy) return;
    setBusy(true);
    const targets = Array.from(selectedIds);
    const hidden: string[] = [];
    try {
      await Promise.all(
        targets.map(async (id) => {
          await updatePost(id, { visibility: "private" });
          hidden.push(id);
        })
      );
      showToast({ message: `Hid ${hidden.length} post(s) (set to Private).`, tone: "success" });
      onPostsUpdated([], hidden);
      setSelectedIds(new Set());
      onClose();
    } catch (e: any) {
      showToast({ message: e?.message || "Failed to hide selected posts.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0 || busy) return;
    setBusy(true);
    const targets = Array.from(selectedIds);
    const deleted: string[] = [];
    try {
      await Promise.all(
        targets.map(async (id) => {
          await deletePost(id);
          deleted.push(id);
        })
      );
      showToast({ message: `Moved ${deleted.length} post(s) to Archives.`, tone: "info" });
      onPostsUpdated(deleted, []);
      setSelectedIds(new Set());
      onClose();
    } catch (e: any) {
      showToast({ message: e?.message || "Failed to delete selected posts.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              maxWidth: isDesktop ? 760 : "94%",
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Manage posts</Text>
              <Text style={[styles.sub, { color: colors.textTertiary }]}>
                Select posts to hide (private) or move to archives
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
              <X size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Toolbar */}
          <View style={[styles.toolbar, { borderBottomColor: colors.divider }]}>
            <TouchableOpacity onPress={toggleAll} style={styles.selectAllBtn}>
              {selectedIds.size === manageablePosts.length && manageablePosts.length > 0 ? (
                <CheckSquare size={16} color={colors.brand} />
              ) : (
                <Square size={16} color={colors.textTertiary} />
              )}
              <Text style={[styles.selectAllText, { color: colors.textPrimary }]}>
                {selectedIds.size === manageablePosts.length && manageablePosts.length > 0
                  ? "Clear all"
                  : `Select all (${manageablePosts.length})`}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.countText, { color: colors.textTertiary }]}>
              {selectedIds.size} selected
            </Text>
          </View>

          {/* Grid of small post preview boxes */}
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={styles.grid}>
            {manageablePosts.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textTertiary }]}>No posts to manage.</Text>
            ) : (
              manageablePosts.map((post) => {
                const id = String(post.id);
                const checked = selectedIds.has(id);
                const thumb = post.image_urls?.[0] || post.imageUrl;
                const snippet = post.title || post.description || post.content || "Untitled post";

                return (
                  <TouchableOpacity
                    key={id}
                    onPress={() => toggleSelect(id)}
                    activeOpacity={0.85}
                    style={[
                      styles.box,
                      {
                        width: isDesktop ? "48.5%" : "100%",
                        backgroundColor: colors.surfaceSunken,
                        borderColor: checked ? colors.brand : colors.border,
                        borderWidth: checked ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.boxTop}>
                      {thumb ? (
                        <AppImage
                          source={{ uri: resolveFileUrl(thumb) || thumb }}
                          style={styles.boxThumb}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={[styles.boxIcon, { backgroundColor: colors.surface }]}>
                          {post.attachments?.length > 0 ? (
                            <FileText size={18} color={colors.brand} />
                          ) : (
                            <ImageIcon size={18} color={colors.textTertiary} />
                          )}
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={2} style={[styles.boxText, { color: colors.textPrimary }]}>
                          {snippet}
                        </Text>
                        <Text style={[styles.boxMeta, { color: colors.textTertiary }]}>
                          {post.createdAt} · {post.visibility || "public"}
                        </Text>
                      </View>
                      {checked ? (
                        <CheckSquare size={18} color={colors.brand} />
                      ) : (
                        <Square size={18} color={colors.textTertiary} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Footer bulk actions */}
          <View style={[styles.footer, { borderTopColor: colors.divider }]}>
            <TouchableOpacity
              onPress={handleBulkHide}
              disabled={selectedIds.size === 0 || busy}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.surfaceSunken,
                  borderColor: colors.border,
                  opacity: selectedIds.size === 0 || busy ? 0.45 : 1,
                },
              ]}
            >
              <EyeOff size={15} color={colors.textPrimary} />
              <Text style={[styles.actionBtnText, { color: colors.textPrimary }]}>Hide</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleBulkDelete}
              disabled={selectedIds.size === 0 || busy}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.destructive,
                  borderColor: colors.destructive,
                  opacity: selectedIds.size === 0 || busy ? 0.45 : 1,
                },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Trash2 size={15} color="#FFFFFF" />
                  <Text style={[styles.actionBtnText, { color: "#FFFFFF" }]}>Delete</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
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
  sub: { fontSize: 12, marginTop: 2 },
  closeBtn: { padding: 6 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACE.x4,
    paddingVertical: SPACE.x2,
    borderBottomWidth: 1,
  },
  selectAllBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  selectAllText: { fontSize: 13, fontWeight: "600" },
  countText: { fontSize: 12 },
  grid: {
    padding: SPACE.x4,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  empty: { padding: 24, textAlign: "center", width: "100%" },
  box: {
    borderRadius: RADIUS.md,
    padding: 10,
  },
  boxTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  boxThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  boxIcon: {
    width: 48,
    height: 48,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  boxText: { fontSize: 13, fontWeight: "600", lineHeight: 17 },
  boxMeta: { fontSize: 11, marginTop: 3 },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    padding: SPACE.x4,
    borderTopWidth: 1,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13, fontWeight: "700" },
});
