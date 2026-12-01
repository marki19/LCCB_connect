import { useState, useRef } from "react";
import { View, Text, TouchableOpacity, Pressable, StyleSheet, Platform, Animated } from "react-native";
import { Repeat2, Trash2, MoreVertical } from "lucide-react-native";
import { useRouter } from "expo-router";
import type { Post } from "../types";
import { useTheme } from "../contexts/ThemeContext";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { apiJson, savePost, undoRepost, unsavePost } from "../lib/api";
import { emitHomeRefresh } from "../lib/realtime";
import { RADIUS } from "../lib/tokens";
import Avatar from "./Avatar";
import { resolveFileUrl, resolveFileUrls } from "../lib/files";
import { PostImageGallery } from "./PostImageGallery";
import WebPreviewCarousel from "./WebPreviewCarousel";
import AttachmentStrip from "./AttachmentStrip";
import PostActionBar from "./PostActionBar";
import InlineCommentsDrawer from "./InlineCommentsDrawer";
import RepostDialog from "./RepostDialog";
import PostMenu from "./PostMenu";
import ReportDialog from "./ReportDialog";
import BlockConfirmDialog from "./BlockConfirmDialog";

interface RepostCardProps {
  post: Post;
  repostInfo: {
    id: string;
    caption?: string;
    created_at: string;
    reposter: {
      id: string;
      name: string;
      initials: string;
      avatarColor: string;
      avatarUrl?: string;
      username?: string;
      course?: string;
      yearLevel?: string;
    };
  };
  onDeleted?: (id: string | number) => void;
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.surface,
      borderRadius: RADIUS.xl,
      marginHorizontal: 16,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.line,
      overflow: "hidden",
    },
    repostContextRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 2,
    },
    repostContextText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textTertiary,
      marginLeft: 6,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 8,
    },
    reposterName: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    repostMeta: {
      fontSize: 12,
      color: colors.textTertiary,
      marginLeft: 5,
      flexShrink: 1,
    },
    captionContainer: {
      paddingHorizontal: 14,
      paddingBottom: 10,
    },
    captionText: {
      fontSize: 15,
      color: colors.textPrimary,
      lineHeight: 21,
    },
    quotedCard: {
      marginHorizontal: 14,
      marginBottom: 10,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    quotedAuthorRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 6,
    },
    quotedAuthorName: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textPrimary,
      marginLeft: 7,
    },
    quotedAuthorMeta: {
      fontSize: 12,
      color: colors.textTertiary,
      marginLeft: 5,
      flexShrink: 1,
    },
    originalTypeBadge: {
      alignSelf: "flex-start",
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 12,
      marginBottom: 6,
    },
    originalTypeText: {
      fontSize: 10,
      fontWeight: "700",
    },
    originalTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 4,
    },
    originalContent: {
      fontSize: 14,
      color: colors.textPrimary,
      lineHeight: 20,
      marginBottom: 8,
    },
  });

export default function RepostCard({ post, repostInfo, onDeleted }: RepostCardProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { showToast } = useToast();
  const styles = createStyles(colors);

  const [repostDialogOpen, setRepostDialogOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [liked, setLiked] = useState(Boolean(post.isLiked));
  const [likeCount, setLikeCount] = useState(post.likes || 0);
  const [commentsCount, setCommentsCount] = useState(post.comments || 0);
  const [showComments, setShowComments] = useState(false);
  const [repostCount, setRepostCount] = useState(post.repost_count || 0);
  const [isSaved, setIsSaved] = useState(Boolean(post.is_saved));
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState({ x: 0, y: 0 });
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const menuButtonRef = useRef<any>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const isReposter = Boolean(profile?.id && profile.id === repostInfo.reposter.id);
  const isOwner = Boolean(profile?.id && profile.id === post.author.id);

  const handleUndoRepost = async () => {
    if (undoing) return;
    setUndoing(true);
    try {
      await undoRepost(post.id);
      showToast({ message: "Repost removed.", tone: "info" });
      onDeleted?.(repostInfo.id || post.id);
    } catch (e: any) {
      showToast({ message: e?.message || "Failed to undo repost", tone: "error" });
    } finally {
      setUndoing(false);
    }
  };

  const handleLike = async () => {
    if (!profile?.id || profile?.role === "guest") {
      showToast({ message: "Please sign in with your institutional account to like posts.", tone: "info" });
      return;
    }
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikeCount((c) => (nextLiked ? c + 1 : Math.max(0, c - 1)));
    Animated.sequence([
      Animated.spring(scaleAnim, { toValue: 1.25, friction: 3, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
    try {
      await apiJson(`/posts/${post.id}/like`, { method: "POST" });
    } catch {
      setLiked(!nextLiked);
      setLikeCount((c) => (nextLiked ? Math.max(0, c - 1) : c + 1));
    }
  };

  const handleToggleSave = async () => {
    if (!profile?.id || profile?.role === "guest") {
      showToast({ message: "Please sign in with your institutional account to save posts.", tone: "info" });
      return;
    }
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    try {
      if (nextSaved) {
        await savePost(String(post.id));
        showToast({ message: "Saved post.", tone: "success" });
      } else {
        await unsavePost(String(post.id));
        showToast({ message: "Removed from saved.", tone: "info" });
      }
    } catch (e: any) {
      setIsSaved(!nextSaved);
      showToast({ message: e?.message || "Failed to update saved state", tone: "error" });
    }
  };

  const openMenu = (e?: any) => {
    e?.stopPropagation?.();
    if (menuButtonRef.current?.measureInWindow) {
      menuButtonRef.current.measureInWindow((x: number, y: number, w: number, h: number) => {
        setMenuAnchor({ x: x + w, y: y + h + 4 });
        setMenuOpen(true);
      });
    } else {
      setMenuOpen(true);
    }
  };

  const getTypeConfig = (type: string) => {
    const configs: Record<string, { label: string; bg: string; text: string }> = {
      website: { label: "Website", bg: colors.badgeWebsiteBg, text: colors.badgeWebsiteText },
      thesis: { label: "Thesis", bg: colors.badgeThesisBg, text: colors.badgeThesisText },
      capstone: { label: "Capstone", bg: colors.badgeCapstoneBg, text: colors.badgeCapstoneText },
      project: { label: "Project", bg: colors.badgeProjectBg, text: colors.badgeProjectText },
      text: { label: "Update", bg: colors.badgeUpdateBg, text: colors.badgeUpdateText },
      image: { label: "Image", bg: colors.badgeImageBg, text: colors.badgeImageText },
      discussion: { label: "Discussion", bg: colors.badgeDiscussionBg, text: colors.badgeDiscussionText },
    };
    return configs[type] || configs["text"];
  };

  const typeConfig = getTypeConfig(post.type);
  const isTextBased = post.type === "text" || post.type === "image" || post.type === "discussion";
  const primaryText = isTextBased ? post.content || post.description : post.description;
  const primaryTitle = isTextBased ? undefined : post.title;
  const imageUrl = post.imageUrl ? resolveFileUrl(post.imageUrl) || post.imageUrl : undefined;
  const imageUrls = resolveFileUrls(post.image_urls || (imageUrl ? [imageUrl] : []));
  const formattedRepostTime =
    repostInfo.created_at && !Number.isNaN(new Date(repostInfo.created_at).getTime())
      ? new Date(repostInfo.created_at).toLocaleDateString()
      : repostInfo.created_at;

  const reposterHandle = repostInfo.reposter.username
    ? `@${repostInfo.reposter.username}`
    : repostInfo.reposter.course || "";
  const originalHandle = (post.author as any).username
    ? `@${(post.author as any).username}`
    : post.author.course || "";

  return (
    <View style={styles.container}>
      {!repostInfo.caption ? (
        <View style={styles.repostContextRow}>
          <Repeat2 size={13} color={colors.textTertiary} strokeWidth={2.2} />
          <Text style={styles.repostContextText}>{repostInfo.reposter.name} reposted</Text>
        </View>
      ) : null}

      {/* Header: Reposter avatar + name + handle/date + Undo/Menu */}
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => router.push(`/profile/${repostInfo.reposter.id}`)}
          style={{ flexDirection: "row", alignItems: "center", flex: 1 }}
        >
          <Avatar
            name={repostInfo.reposter.name}
            avatarUrl={repostInfo.reposter.avatarUrl}
            size={38}
            style={{ marginRight: 10 }}
          />
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, flexWrap: "wrap" }}>
            <Text style={styles.reposterName} numberOfLines={1}>
              {repostInfo.reposter.name}
            </Text>
            <Text style={styles.repostMeta} numberOfLines={1}>
              {reposterHandle ? `${reposterHandle} · ` : ""}
              {formattedRepostTime}
            </Text>
          </View>
        </Pressable>

        {isReposter ? (
          <TouchableOpacity
            onPress={handleUndoRepost}
            disabled={undoing}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Undo repost"
            style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 4, opacity: undoing ? 0.5 : 1 }}
          >
            <Trash2 size={14} color={colors.textTertiary} />
            <Text style={{ fontSize: 12, color: colors.textTertiary, marginLeft: 4, fontWeight: "600" }}>Undo</Text>
          </TouchableOpacity>
        ) : (
          <Pressable
            ref={menuButtonRef}
            onPress={openMenu}
            accessibilityRole="button"
            accessibilityLabel="Post actions"
            hitSlop={8}
            style={{ paddingHorizontal: 6, paddingVertical: 4 }}
          >
            <MoreVertical size={18} color={colors.textTertiary} />
          </Pressable>
        )}
      </View>

      {/* Quote caption */}
      {repostInfo.caption ? (
        <View style={styles.captionContainer}>
          <Text style={styles.captionText}>{repostInfo.caption}</Text>
        </View>
      ) : null}

      {/* Quoted original post card */}
      <TouchableOpacity
        style={styles.quotedCard}
        onPress={() => router.push(`/post/${post.id}`)}
        activeOpacity={0.95}
      >
        <View style={styles.quotedAuthorRow}>
          <Avatar name={post.author.name} avatarUrl={post.author.avatarUrl} size={22} />
          <Text style={styles.quotedAuthorName} numberOfLines={1}>
            {post.author.name}
          </Text>
          <Text style={styles.quotedAuthorMeta} numberOfLines={1}>
            {originalHandle ? `${originalHandle} · ` : ""}
            {post.createdAt}
          </Text>
        </View>

        {!isTextBased && (
          <View style={[styles.originalTypeBadge, { backgroundColor: typeConfig.bg }]}>
            <Text style={[styles.originalTypeText, { color: typeConfig.text }]}>{typeConfig.label}</Text>
          </View>
        )}

        {primaryTitle ? <Text style={styles.originalTitle}>{primaryTitle}</Text> : null}
        {primaryText ? <Text style={styles.originalContent}>{primaryText}</Text> : null}

        {(imageUrls.length > 0 || imageUrl) && (
          <View style={{ marginBottom: 6, borderRadius: 10, overflow: "hidden" }}>
            <PostImageGallery images={imageUrls} fallbackImageUrl={imageUrl} />
          </View>
        )}

        {(post.preview_metadata || post.previewUrl || (post as any).live_url || (post.attachments && post.attachments.length > 0)) ? (
          <WebPreviewCarousel
            primaryUrl={post.previewUrl}
            liveUrl={(post as any).live_url}
            metadata={post.preview_metadata}
            attachments={post.attachments}
            postId={post.id}
            authorId={post.author.id}
            authorName={post.author.name}
            authorAvatarUrl={post.author.avatarUrl || undefined}
            isOwner={isOwner}
            viewerMode="card"
            style={{ marginBottom: 6 }}
          />
        ) : null}

        <AttachmentStrip
          attachments={post.attachments}
          postId={post.id}
          authorId={post.author.id}
          authorName={post.author.name}
          authorAvatarUrl={post.author.avatarUrl || undefined}
          isOwner={isOwner}
          mode="card"
          excludePreviewable
        />
      </TouchableOpacity>

      <View style={{ height: 1, backgroundColor: colors.divider }} />

      <PostActionBar
        postId={post.id}
        postTitle={primaryTitle || post.author.name}
        liked={liked}
        likeCount={likeCount}
        commentsCount={commentsCount}
        showComments={showComments}
        repostCount={repostCount}
        isSaved={isSaved}
        allowReposts={post.allow_reposts !== false}
        scaleAnim={scaleAnim}
        onLike={handleLike}
        onToggleComments={() => setShowComments((v) => !v)}
        onRepostPress={() => setRepostDialogOpen(true)}
        onToggleSave={handleToggleSave}
      />

      {showComments && (
        <View
          onStartShouldSetResponder={() => true}
          {...(Platform.OS === "web" ? ({ onClick: (e: any) => e.stopPropagation() } as any) : {})}
          style={Platform.OS === "web" ? ({ cursor: "default" } as any) : undefined}
        >
          <InlineCommentsDrawer
            postId={post.id}
            initialCount={commentsCount}
            onCountChange={(newCount) => setCommentsCount(newCount)}
          />
        </View>
      )}

      {menuOpen ? (
        <PostMenu
          post={post}
          onClose={() => setMenuOpen(false)}
          onReport={() => setReportDialogOpen(true)}
          onBlock={() => setBlockDialogOpen(true)}
          anchorX={menuAnchor.x}
          anchorY={menuAnchor.y}
        />
      ) : null}

      <RepostDialog
        postId={String(post.id)}
        isOpen={repostDialogOpen}
        onClose={() => setRepostDialogOpen(false)}
        onSuccess={() => {
          setRepostDialogOpen(false);
          setRepostCount((c) => c + 1);
          showToast({ message: "Reposted to feed.", tone: "success" });
          emitHomeRefresh();
        }}
      />

      <ReportDialog
        targetType="post"
        targetId={post.id}
        isOpen={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
        onSuccess={() => setReportDialogOpen(false)}
      />

      <BlockConfirmDialog
        targetUserId={post.author.id}
        targetUserName={post.author.name}
        isOpen={blockDialogOpen}
        onClose={() => setBlockDialogOpen(false)}
        onBlocked={() => setBlockDialogOpen(false)}
      />
    </View>
  );
}
