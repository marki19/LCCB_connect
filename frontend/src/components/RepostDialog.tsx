import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Keyboard, Platform, Modal, Pressable } from "react-native";
import { X, Send, PenLine, Repeat2 } from "lucide-react-native";
import { useTheme } from "../contexts/ThemeContext";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { RADIUS, SPACE } from "../lib/tokens";
import { createRepost } from "../lib/api";

interface RepostDialogProps {
  postId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const createStyles = (colors: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  container: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACE.x4,
    paddingTop: SPACE.x4,
    paddingBottom: SPACE.x5,
    maxHeight: "85%",
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: colors.border,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: SPACE.x4,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: SPACE.x3,
  },
  optionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACE.x3,
    paddingHorizontal: SPACE.x3,
    borderRadius: RADIUS.md,
    marginBottom: SPACE.x2,
  },
  optionButtonActive: {
    backgroundColor: colors.primarySurface,
  },
  optionIcon: {
    marginRight: SPACE.x3,
  },
  optionText: {
    fontSize: 16,
    fontWeight: "500",
    color: colors.textPrimary,
  },
  optionTextActive: {
    color: colors.primary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: SPACE.x3,
  },
  composerContainer: {
    marginTop: SPACE.x2,
  },
  composerLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textPrimary,
    marginBottom: SPACE.x2,
  },
  composerInput: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: SPACE.x4,
    paddingVertical: SPACE.x3,
    fontSize: 15,
    color: colors.textPrimary,
    minHeight: 100,
    textAlignVertical: "top",
  },
  composerFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACE.x3,
    paddingTop: SPACE.x3,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  charCount: {
    fontSize: 12,
    color: colors.textTertiary,
  },
  postButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: SPACE.x5,
    paddingVertical: SPACE.x2,
    borderRadius: RADIUS.md,
  },
  postButtonDisabled: {
    opacity: 0.5,
  },
  postButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textOnPrimary,
    marginLeft: SPACE.x2,
  },
  charCountWarning: {
    color: colors.warning,
  },
  charCountDanger: {
    color: colors.destructive,
  },
});

export default function RepostDialog({ postId, isOpen, onClose, onSuccess }: RepostDialogProps) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const styles = createStyles(colors);
  const containerRef = useRef<any>(null);
  const previouslyFocused = useRef<any>(null);

  const [mode, setMode] = useState<"instant" | "caption">("instant");
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setMode("instant");
      setCaption("");
      setLoading(false);
    }
  }, [isOpen]);

  // Focus management for accessibility
  useEffect(() => {
    if (!isOpen) return;

    if (Platform.OS === "web") {
      const doc: any = (globalThis as any).document;
      previouslyFocused.current = doc?.activeElement ?? null;
    }

    const timeout = setTimeout(() => {
      containerRef.current?.focus?.();
    }, 50);
    return () => {
      clearTimeout(timeout);
      if (Platform.OS === "web" && previouslyFocused.current) {
        try {
          previouslyFocused.current.focus?.();
        } catch {}
      }
    };
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen || Platform.OS !== "web") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handlePost = async () => {
    if (loading) return;

    if (!profile?.id || profile?.role === "guest") {
      showToast({ message: "Please sign in with your institutional account to repost.", tone: "info" });
      return;
    }

    if (mode === "caption" && !caption.trim()) {
      showToast({ message: "Please enter a caption or choose Repost without one.", tone: "info" });
      return;
    }

    setLoading(true);
    try {
      await createRepost(postId, mode === "caption" ? caption.trim() : undefined);
      setMode("instant");
      setCaption("");
      onSuccess();
      onClose();
    } catch (e: any) {
      if (e.code === "ALREADY_REPOSTED" || e.code === "DUPLICATE_REPOST") {
        showToast({ message: "You've already reposted this post.", tone: "info" });
      } else if (e.code === "REPOSTS_NOT_ALLOWED") {
        showToast({ message: "The author has disabled reposts for this post.", tone: "error" });
      } else if (e.code === "BLOCKED" || e.code === "ALREADY_BLOCKED") {
        showToast({ message: "You cannot repost content from a blocked user.", tone: "error" });
      } else if (e.code === "POST_NOT_FOUND" || e.code === "POST_DELETED") {
        showToast({ message: "The original post is no longer available.", tone: "error" });
      } else {
        showToast({ message: e.message || "Failed to repost. Please try again.", tone: "error" });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setMode("instant");
    setCaption("");
    if (Platform.OS !== "web") {
      Keyboard.dismiss();
    }
  };

  if (!isOpen) return null;

  const charCount = caption.length;
  const isNearLimit = charCount > 260;
  const isOverLimit = charCount > 280;

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[
          styles.overlay,
          Platform.OS === "web" ? { justifyContent: "center", alignItems: "center", padding: SPACE.x4 } : undefined,
        ]}
        onPress={(e) => {
          e.stopPropagation?.();
          onClose();
        }}
        accessibilityLabel="Close repost dialog"
      >
        <View
          ref={containerRef}
          onStartShouldSetResponder={() => true}
          {...(Platform.OS === "web" ? ({ onClick: (e: any) => e.stopPropagation() } as any) : {})}
          style={[
            styles.container,
            { elevation: 20 },
            Platform.OS === "web"
              ? { width: "100%", maxWidth: mode === "instant" ? 260 : 440, borderRadius: RADIUS.xl }
              : undefined,
          ]}
          accessibilityViewIsModal
          accessibilityRole="dialog"
          accessibilityLabel="Repost or Quote dialog"
        >
          {mode === "instant" ? (
            <View style={{ paddingVertical: SPACE.x1 }}>
              <TouchableOpacity
                style={[styles.optionButton, { marginBottom: 4 }]}
                onPress={handlePost}
                disabled={loading}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Repost"
              >
                <Repeat2 size={20} color={colors.textPrimary} style={styles.optionIcon} strokeWidth={2} />
                <Text style={[styles.optionText, { fontWeight: "600" }]}>
                  {loading ? "Reposting..." : "Repost"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.optionButton, { marginBottom: 0 }]}
                onPress={() => setMode("caption")}
                disabled={loading}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Quote"
              >
                <PenLine size={20} color={colors.textPrimary} style={styles.optionIcon} strokeWidth={2} />
                <Text style={[styles.optionText, { fontWeight: "600" }]}>Quote</Text>
              </TouchableOpacity>
            </View>
          ) : (
          <>
            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", marginBottom: SPACE.x2 }}
              onPress={handleBack}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Back to repost options"
            >
              <X size={22} color={colors.textSecondary} />
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.textPrimary, marginLeft: SPACE.x3 }}>Quote post</Text>
            </TouchableOpacity>

            <View style={styles.divider} accessible={false} accessibilityElementsHidden={true} importantForAccessibility="no-hide-descendants" />

            <Text style={styles.composerLabel}>Your thoughts (optional)</Text>
            <TextInput
              style={styles.composerInput}
              multiline
              placeholder="What's on your mind?"
              value={caption}
              onChangeText={setCaption}
              maxLength={280}
              autoFocus
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Caption for repost"
              accessibilityHint="Optional. Add your thoughts about this post."
            />

            <View style={styles.composerFooter}>
              <Text
                style={[
                  styles.charCount,
                  isOverLimit && styles.charCountDanger,
                  isNearLimit && !isOverLimit && styles.charCountWarning,
                ]}
                accessibilityLiveRegion="polite"
              >
                {charCount}/280
              </Text>
              <TouchableOpacity
                style={[
                  styles.postButton,
                  loading || (!caption.trim() && mode === "caption") ? styles.postButtonDisabled : {},
                ]}
                onPress={handlePost}
                disabled={loading || (!caption.trim() && mode === "caption")}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Post repost with caption"
                accessibilityState={{ disabled: loading || (!caption.trim() && mode === "caption") }}
              >
                <Send size={18} color={colors.textOnPrimary}  />
                <Text style={styles.postButtonText}>
                  {loading ? "Posting..." : "Post"}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
        </View>
      </Pressable>
    </Modal>
  );
}