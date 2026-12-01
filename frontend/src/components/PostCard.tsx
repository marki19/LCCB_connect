import { memo, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, Pressable, Linking, Alert, Animated, Platform, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { Heart, MessageCircle, Share2, ExternalLink, Globe, Users, UserCheck, Lock, MoreVertical, Building2, Megaphone } from "lucide-react-native";
import { useRouter } from "expo-router";
import type { Post } from "../types";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { ThemeTokens, elevation, RADIUS, SPACE, TYPE } from "../lib/tokens";
import { apiJson, deletePost, deleteThesis, getThesisFileUrl, savePost, unsavePost } from "../lib/api";
import { emitHomeRefresh } from "../lib/realtime";
import { moderateContent } from "../lib/adminApi";
import { isAdminRole, isSuperAdminRole } from "../lib/roles";
import PostMenu from "./PostMenu";
import PostActionBar from "./PostActionBar";
import RepostDialog from "./RepostDialog";
import ReportDialog from "./ReportDialog";
import BlockConfirmDialog from "./BlockConfirmDialog";
import InlineCommentsDrawer from "./InlineCommentsDrawer";
import { PostImageGallery } from "./PostImageGallery";
import Button from "./ui/Button";
import Modal from "./ui/Modal";
import Avatar from "./Avatar";
import { resolveFileUrl, resolveFileUrls } from "../lib/files";
import { AppImage } from "./AppImage";
import AttachmentStrip from "./AttachmentStrip";
import WebPreviewCarousel from "./WebPreviewCarousel";
import RichText from "./mentions/RichText";

function getTypeConfig(post: Post, colors: ThemeTokens): { label: string; bg: string; text: string } {
  if (post.kind === "repository" && post.repository_type) {
    if (post.repository_type === "capstone") {
      return { label: "Capstone", bg: colors.badgeCapstoneBg, text: colors.badgeCapstoneText };
    }
    if (post.repository_type === "thesis") {
      return { label: "Thesis", bg: colors.badgeThesisBg, text: colors.badgeThesisText };
    }
    return { label: "Project", bg: colors.badgeProjectBg, text: colors.badgeProjectText };
  }
  if (post.kind === "announcement") {
    return { label: "Announcement", bg: colors.badgeAnnouncementBg, text: colors.badgeAnnouncementText };
  }
  const type = post.type || "text";
  const configs: Record<string, { label: string; bg: string; text: string }> = {
    website:  { label: "Website",  bg: colors.badgeWebsiteBg,  text: colors.badgeWebsiteText },
    thesis:   { label: "Thesis",   bg: colors.badgeThesisBg,   text: colors.badgeThesisText },
    capstone: { label: "Capstone", bg: colors.badgeCapstoneBg, text: colors.badgeCapstoneText },
    project:  { label: "Project",  bg: colors.badgeProjectBg,  text: colors.badgeProjectText },
    text:     { label: "Update",   bg: colors.badgeUpdateBg,   text: colors.badgeUpdateText },
    image:    { label: "Image",    bg: colors.badgeImageBg,    text: colors.badgeImageText },
    discussion: { label: "Discussion", bg: colors.badgeDiscussionBg, text: colors.badgeDiscussionText },
    announcement: { label: "Announcement", bg: colors.badgeAnnouncementBg, text: colors.badgeAnnouncementText },
  };
  return configs[type] || configs["text"];
}

function getVisibilityLabel(visibility: string): string {
  switch (visibility) {
    case "public": return "Public";
    case "department": return "Department";
    case "friends": return "Friends";
    case "custom": return "Custom";
    case "private": return "Private";
    case "announcement": return "Announcement";
    default: return "Public";
  }
}

function getVisibilityColors(visibility: string, colors: ThemeTokens): { bg: string; text: string; iconColor: string } {
  switch (visibility) {
    case "public": return { bg: colors.badgePublicBg, text: colors.badgePublicText, iconColor: colors.badgePublicText };
    case "department": return { bg: colors.brandWash, text: colors.brand, iconColor: colors.brand };
    case "friends": return { bg: colors.badgeFriendsBg, text: colors.badgeFriendsText, iconColor: colors.badgeFriendsText };
    case "custom": return { bg: colors.badgeCustomBg, text: colors.badgeCustomText, iconColor: colors.badgeCustomText };
    case "private": return { bg: colors.badgePrivateBg, text: colors.badgePrivateText, iconColor: colors.badgePrivateText };
    case "announcement": return { bg: colors.badgeAnnouncementBg, text: colors.badgeAnnouncementText, iconColor: colors.badgeAnnouncementText };
    default: return { bg: colors.surfaceSunken, text: colors.textTertiary, iconColor: colors.textTertiary };
  }
}

// VisibilityBadge component — shown for ALL viewers
function VisibilityBadge({ visibility }: { visibility: string }) {
  const { colors } = useTheme();
  const label = getVisibilityLabel(visibility);
  const { text, iconColor } = getVisibilityColors(visibility, colors);
  
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: 8 }}>
      {(() => {
        switch (visibility) {
          case "public": return <Globe size={12} color={iconColor} />;
          case "department": return <Building2 size={12} color={iconColor} />;
          case "friends": return <Users size={12} color={iconColor} />;
          case "custom": return <UserCheck size={12} color={iconColor} />;
          case "private": return <Lock size={12} color={iconColor} />;
          case "announcement": return <Megaphone size={12} color={iconColor} />;
          default: return <Globe size={12} color={iconColor} />;
        }
      })()}
      <Text style={{ fontSize: 11, color: text, marginLeft: 3 }}>{label}</Text>
    </View>
  );
}

function PostCard({
  post,
  onDeleted,
  style,
}: {
  post: Post;
  onDeleted?: (id: string | number) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [liked, setLiked] = useState(post.isLiked);
  const [likeCount, setLikeCount] = useState(post.likes);
  const [imageUrls, setImageUrls] = useState<string[]>(
    resolveFileUrls(
      post.image_urls && post.image_urls.length > 0
        ? post.image_urls
        : (post.imageUrl ? [post.imageUrl] : [])
    )
  );
  const [imageUrl, setImageUrl] = useState<string | undefined>(
    resolveFileUrl(post.imageUrl) || undefined
  );
  const [showComments, setShowComments] = useState(false);
  const [textExpanded, setTextExpanded] = useState(false);
  const [commentsCount, setCommentsCount] = useState(post.comments || 0);
  const [repostCount, setRepostCount] = useState((post as any).repost_count ?? 0);
  const [isSaved, setIsSaved] = useState<boolean>(Boolean(post.is_saved));
  const [previewImageAspect, setPreviewImageAspect] = useState<number | null>(null);

  useEffect(() => {
    setPreviewImageAspect(null);
  }, [post.preview_metadata?.image]);

  const handlePreviewImageLoad = useCallback((e: any) => {
    const w = e?.source?.width;
    const h = e?.source?.height;
    if (typeof w === "number" && typeof h === "number" && w > 0 && h > 0) {
      setPreviewImageAspect(w / h);
    }
  }, []);

  // Dialog states
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [repostDialogOpen, setRepostDialogOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const scaleAnim = useMemo(() => new Animated.Value(1), []);
  const menuButtonRef = useRef<any>(null);
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();

  const { profile } = useAuth();
  const { colors } = useTheme();
  const isOwner = !!profile?.id && profile.id === post.author.id;
  const isAdminMod = isAdminRole(profile?.role);
  const isSuperAdminMod = isSuperAdminRole(profile?.role);

  const handleAdminModerate = async (action: "hide" | "delete") => {
    setMenuOpen(false);
    try {
      const targetType = post.type === "thesis" ? "thesis" : "post";
      await moderateContent(
        targetType,
        String(post.id),
        action,
        action === "delete" ? "Removed by superadmin from feed" : "Hidden by administrator from feed"
      );
      showToast({
        message: action === "delete" ? "Post permanently deleted." : "Post hidden from feed.",
        tone: "info",
      });
      onDeleted?.(post.id);
    } catch (e: any) {
      setNotice(e?.message || `Failed to ${action} post`);
    }
  };

  const openMenu = useCallback(() => {
    if (menuButtonRef.current?.measure) {
      menuButtonRef.current.measure((_x: number, _y: number, width: number, height: number, pageX: number, pageY: number) => {
        if (typeof pageX === "number" && typeof pageY === "number") {
          setMenuAnchor({ x: pageX + width, y: pageY + height });
        }
        setMenuOpen(true);
      });
    } else {
      setMenuOpen(true);
    }
  }, []);

  const handleEdit = () => {
    if (post.type === "thesis" && post.kind !== "repository") {
      // Legacy theses are edited in the deposit screen (backend: PUT /theses/:id).
      router.push({
        pathname: "/upload-thesis",
        params: { thesisId: String(post.id) },
      });
      return;
    }
    const postImages = post.image_urls && post.image_urls.length > 0
      ? post.image_urls
      : (post.imageUrl ? [post.imageUrl] : []);

    router.push({
      pathname: "/create",
      params: {
        postId: String(post.id),
        editTitle: post.title ?? "",
        editContent: post.description ?? "",
        editType: post.type ?? "text",
        editKind: post.kind ?? (post.repository_type ? "repository" : "discussion"),
        editRepositoryType: post.repository_type ?? "",
        editRepositoryCategory: post.repository_category ?? "",
        editLiveUrl: post.live_url ?? "",
        editTech: (post.tags ?? []).join(", "),
        editUrl: post.previewUrl ?? "",
        editVisibility: post.visibility ?? "public",
        editImages: JSON.stringify(postImages),
        editAttachments: JSON.stringify(post.attachments ?? []),
        editMentions: JSON.stringify(post.mentions ?? []),
      },
    });
  };

  const handleDelete = () => {
    setMenuOpen(false);
    setConfirmDelete(true);
  };

  const performDelete = async () => {
    const isThesis = post.type === "thesis";
    setDeleting(true);
    try {
      if (isThesis) {
        await deleteThesis(post.id);
      } else {
        await deletePost(post.id);
      }
      setConfirmDelete(false);
      showToast({ message: isThesis ? "Thesis deleted." : "Post deleted.", tone: "info" });
      onDeleted?.(post.id);
    } catch (e: any) {
      setConfirmDelete(false);
      setNotice(e.message || "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  const handleRepost = () => {
    setRepostDialogOpen(true);
  };

  const handleRepostSuccess = () => {
    setRepostDialogOpen(false);
    setRepostCount((c: number) => c + 1);
    showToast({ message: "Reposted to feed.", tone: "success" });
    emitHomeRefresh();
  };

  const handleReportSuccess = () => {
    setReportDialogOpen(false);
  };

  const handleBlockSuccess = () => {
    setBlockDialogOpen(false);
  };

  const handleToggleSave = async () => {
    if (!profile?.id || profile?.role === "guest") {
      Alert.alert("Sign In Required", "Please sign in to save posts.");
      return;
    }
    const next = !isSaved;
    setIsSaved(next);
    try {
      if (next) {
        await savePost(post.id);
      } else {
        await unsavePost(post.id);
      }
      showToast({
        message: next ? "Post saved to bookmarks." : "Post removed from bookmarks.",
        tone: "success",
      });
    } catch (e: any) {
      setIsSaved(!next);
      Alert.alert("Error", e.message || "Failed to update saved post");
    }
  };

  const handleLike = async () => {
    if (!profile?.id || profile?.role === "guest") {
      setNotice("Please sign in with your institutional account to like posts.");
      return;
    }

    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 1.35, duration: 110, useNativeDriver: Platform.OS !== "web" }),
      Animated.timing(scaleAnim, { toValue: 0.88, duration: 80, useNativeDriver: Platform.OS !== "web" }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 110, useNativeDriver: Platform.OS !== "web" }),
    ]).start();

    const newLiked = !liked;
    setLiked(newLiked);
    setLikeCount(newLiked ? likeCount + 1 : likeCount - 1);

    try {
      await apiJson(`/posts/${post.id}/like`, { method: "POST" });
    } catch (e) {
      setLiked(!newLiked);
      setLikeCount(newLiked ? likeCount - 1 : likeCount + 1);
      console.error("Failed to toggle like via SQL backend:", e);
    }
  };

  const typeConfig = getTypeConfig(post, colors);

  // For text/image/discussion types, content is the primary body (not title/description)
  const isTextBased = post.type === "text" || post.type === "image" || post.type === "discussion";
  const primaryText = isTextBased ? (post.content || post.description) : post.description;
  const primaryTitle = isTextBased ? undefined : post.title;
  const hasMediaOrLink =
    imageUrls.length > 0 ||
    Boolean(imageUrl) ||
    Boolean(post.preview_metadata) ||
    Boolean(post.previewUrl) ||
    Boolean(post.attachments && post.attachments.length > 0);
  const trimmedText = (primaryText || "").trim();
  const lineBreakCount = (trimmedText.match(/\n/g) || []).length;
  const isPureShortText =
    isTextBased && !hasMediaOrLink && trimmedText.length > 0 && trimmedText.length <= 80 && lineBreakCount <= 2;
  const isPureMediumText =
    isTextBased && !hasMediaOrLink && !isPureShortText && trimmedText.length <= 180 && lineBreakCount <= 3;
  const isLongText = isTextBased && (trimmedText.length > 260 || lineBreakCount >= 5);

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.97}
        accessibilityLabel={`${post.author.name}: ${primaryTitle || primaryText}`}
        onPress={() => {
          router.push(`/post/${post.id}`);
        }}
      style={[
        {
          backgroundColor: colors.panel,
          borderRadius: RADIUS.xxl,
          marginHorizontal: 16,
          marginBottom: 12,
          borderWidth: 1,
          borderColor: colors.line,
          overflow: "hidden",
          ...elevation("sm", colors),
        },
        Platform.OS === "web" ? ({ cursor: "pointer" } as any) : undefined,
        style,
      ]}
    >
      {/* Author row */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${post.author.name}'s profile`}
          onPress={(e) => {
            e.stopPropagation?.();
            if (post.author?.id) {
              router.push(`/profile/${post.author.id}`);
            }
          }}
          style={({ pressed }: any) => ({
            flex: 1,
            minWidth: 0,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 }}>
            <Avatar
              name={post.author.name}
              avatarUrl={post.author.avatarUrl}
              size={42}
              style={{ marginRight: 10 }}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: colors.textPrimary }}>
                {post.author.name}
              </Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: colors.textTertiary, marginTop: 1 }}>
                {post.author.course || "—"} · {post.author.yearLevel || "—"}
              </Text>
            </View>
          </View>
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 0, marginLeft: 8 }}>
          {/* Visibility badge — shown for ALL viewers */}
          {post.visibility ? (
            <VisibilityBadge visibility={post.visibility} />
          ) : null}
          <Text style={{ fontSize: 11, color: colors.textTertiary }}>{post.createdAt}</Text>
          <Pressable
            ref={menuButtonRef}
            onPress={openMenu}
            accessibilityRole="button"
            accessibilityLabel="Post actions"
            hitSlop={8}
            style={{ paddingHorizontal: 6, paddingVertical: 4, marginLeft: 2 }}
          >
            <MoreVertical size={18} color={colors.textTertiary} />
          </Pressable>
        </View>
      </View>

      {/* Content: title + primary text */}
      <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
        {primaryTitle ? (
          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.textPrimary, marginBottom: 5 }}>{primaryTitle}</Text>
        ) : null}
        {primaryText ? (
          <>
            <RichText
              text={primaryText}
              mentions={post.mentions}
              numberOfLines={!isTextBased ? 2 : isLongText && !textExpanded ? 4 : 0}
              style={
                isPureShortText
                  ? { fontSize: 20, lineHeight: 28, fontWeight: "600", color: colors.textPrimary, paddingTop: 2, paddingBottom: 4 }
                  : isPureMediumText
                  ? { fontSize: 16, lineHeight: 24, fontWeight: "500", color: colors.textPrimary }
                  : { fontSize: 14, lineHeight: 21, color: primaryTitle ? colors.textSecondary : colors.textPrimary }
              }
            />
            {isLongText ? (
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation?.();
                  setTextExpanded((v) => !v);
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={textExpanded ? "Show less" : "See more"}
                style={{ alignSelf: "flex-start", marginTop: 4, paddingVertical: 2 }}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.action }}>
                  {textExpanded ? "Show less" : "See more"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </>
        ) : null}
      </View>

      <PostImageGallery
        images={imageUrls}
        fallbackImageUrl={imageUrl}
      />

      {/* Type badge + tags */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 14, paddingBottom: 12, gap: 6 }}>
        <View style={{ backgroundColor: typeConfig.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: typeConfig.text }}>{typeConfig.label}</Text>
        </View>
        {(post.tags || []).map((tag) => (
          <View key={tag} style={{ backgroundColor: colors.surfaceSunken, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 }}>
            <Text style={{ fontSize: 11, color: colors.textSecondary }}>#{tag}</Text>
          </View>
        ))}
      </View>

      {/* Website / Link & Previewable Document Carousel */}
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
          style={{ marginHorizontal: 14, marginBottom: 12 }}
        />
      ) : null}

      {/* Non-previewable Document Attachments */}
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

      {/* Divider */}
      <View style={{ height: 1, backgroundColor: colors.divider }} />

      {/* Actions — Heart/Like, Comment, Repost, Save, Share */}
      <PostActionBar
        postId={post.id}
        postTitle={primaryTitle || post.author.name}
        liked={Boolean(liked)}
        likeCount={likeCount}
        commentsCount={commentsCount}
        showComments={showComments}
        repostCount={repostCount}
        isSaved={isSaved}
        allowReposts={post.allow_reposts !== false}
        scaleAnim={scaleAnim}
        onLike={handleLike}
        onToggleComments={() => setShowComments((v) => !v)}
        onRepostPress={handleRepost}
        onToggleSave={handleToggleSave}
      />
      {/* Inline Comments Drawer */}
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

      {/* Dialogs */}
    </TouchableOpacity>

    {menuOpen ? (
      <PostMenu
        post={post}
        onClose={() => setMenuOpen(false)}
        onEdit={isOwner ? handleEdit : undefined}
        onDelete={isOwner ? handleDelete : undefined}
        onRepost={handleRepost}
        onReport={() => setReportDialogOpen(true)}
        onBlock={() => setBlockDialogOpen(true)}
        onSave={handleToggleSave}
        onAdminHide={!isOwner && isAdminMod ? () => void handleAdminModerate("hide") : undefined}
        onAdminDelete={!isOwner && isSuperAdminMod ? () => void handleAdminModerate("delete") : undefined}
        isSaved={isSaved}
        anchorX={menuAnchor.x}
        anchorY={menuAnchor.y}
      />
    ) : null}

    <RepostDialog
      postId={post.id}
      isOpen={repostDialogOpen}
      onClose={() => setRepostDialogOpen(false)}
      onSuccess={handleRepostSuccess}
    />
    <ReportDialog
      targetType="post"
      targetId={post.id}
      isOpen={reportDialogOpen}
      onClose={() => setReportDialogOpen(false)}
      onSuccess={handleReportSuccess}
    />
    <BlockConfirmDialog
      targetUserId={post.author.id}
      targetUserName={post.author.name}
      isOpen={blockDialogOpen}
      onClose={() => setBlockDialogOpen(false)}
      onBlocked={handleBlockSuccess}
    />

    <Modal
      visible={confirmDelete}
      onClose={() => {
        if (!deleting) setConfirmDelete(false);
      }}
      maxWidth={440}
      accessibilityLabel="Delete confirmation"
    >
      <View style={{ padding: SPACE.x6 }}>
        <Text style={{ ...TYPE.h2, color: colors.textPrimary }}>
          {post.type === "thesis" ? "Delete thesis?" : "Delete post?"}
        </Text>
        <Text style={{ ...TYPE.body, color: colors.textSecondary, marginTop: SPACE.x2 }}>
          {post.type === "thesis"
            ? "This removes the deposit from the repository and cannot be undone."
            : "This removes the post for everyone and cannot be undone."}
        </Text>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: SPACE.x3, marginTop: SPACE.x5 }}>
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => setConfirmDelete(false)}
            disabled={deleting}
          />
          <Button
            label={post.type === "thesis" ? "Delete thesis" : "Delete post"}
            variant="danger"
            onPress={() => void performDelete()}
            loading={deleting}
          />
        </View>
      </View>
    </Modal>

    <Modal
      visible={!!notice}
      onClose={() => setNotice(null)}
      maxWidth={420}
      accessibilityLabel="Notice"
    >
      <View style={{ padding: SPACE.x6 }}>
        <Text style={{ ...TYPE.h2, color: colors.textPrimary }}>Notice</Text>
        <Text style={{ ...TYPE.body, color: colors.textSecondary, marginTop: SPACE.x2 }}>
          {notice}
        </Text>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: SPACE.x5 }}>
          <Button label="Got it" onPress={() => setNotice(null)} />
        </View>
      </View>
    </Modal>
  </>
  );
}

export default memo(PostCard);
