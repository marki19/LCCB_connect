import { View, Text, TouchableOpacity, Animated, Platform, Share } from "react-native";
import { Heart, MessageCircle, Repeat2, Bookmark, Share as ShareIcon } from "lucide-react-native";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";

interface PostActionBarProps {
  postId: string | number;
  postTitle?: string;
  isThesis?: boolean;
  liked: boolean;
  likeCount: number;
  commentsCount: number;
  showComments?: boolean;
  repostCount: number;
  isSaved: boolean;
  allowReposts?: boolean;
  scaleAnim?: Animated.Value;
  onLike: () => void;
  onToggleComments: () => void;
  onRepostPress: () => void;
  onToggleSave: () => void;
}

export default function PostActionBar({
  postId,
  postTitle,
  isThesis = false,
  liked,
  likeCount,
  commentsCount,
  showComments = false,
  repostCount,
  isSaved,
  allowReposts = true,
  scaleAnim,
  onLike,
  onToggleComments,
  onRepostPress,
  onToggleSave,
}: PostActionBarProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();

  const handleShareLink = async () => {
    const webOrigin =
      Platform.OS === "web" && typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://lccb-connect.vercel.app";
    const shareUrl = `${webOrigin}/post/${postId}`;

    if (Platform.OS === "web") {
      try {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareUrl);
          showToast({ message: "Post link copied to clipboard.", tone: "success" });
          return;
        }
      } catch {
        // fallback below
      }
      showToast({ message: shareUrl, tone: "info" });
      return;
    }

    try {
      await Share.share({
        title: postTitle || "LCCB Connect Post",
        message: shareUrl,
        url: shareUrl,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const likeButton = (
    <TouchableOpacity
      onPress={(e) => {
        e.stopPropagation?.();
        onLike();
      }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={liked ? "Unlike this post" : "Like this post"}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 10,
        minHeight: 42,
        cursor: "pointer" as any,
      }}
    >
      <Heart
        size={18}
        color={liked ? colors.destructive : colors.textTertiary}
        fill={liked ? colors.destructive : "transparent"}
        strokeWidth={1.9}
      />
      <Text
        style={{
          fontSize: 12,
          color: liked ? colors.destructive : colors.textTertiary,
          marginLeft: 5,
          fontWeight: "600",
        }}
      >
        {likeCount}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingVertical: 4 }}>
      {!isThesis && (
        <>
          {scaleAnim ? (
            <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>{likeButton}</Animated.View>
          ) : (
            likeButton
          )}

          <TouchableOpacity
            onPress={(e) => {
              e.stopPropagation?.();
              onToggleComments();
            }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Open comments"
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 10,
              minHeight: 42,
              cursor: "pointer" as any,
            }}
          >
            <MessageCircle
              size={18}
              color={showComments ? colors.action : colors.textTertiary}
              strokeWidth={1.9}
            />
            <Text
              style={{
                fontSize: 12,
                color: showComments ? colors.action : colors.textTertiary,
                marginLeft: 5,
                fontWeight: "600",
              }}
            >
              {commentsCount}
            </Text>
          </TouchableOpacity>
        </>
      )}

      {allowReposts && (
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            onRepostPress();
          }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Repost or quote"
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 10,
            minHeight: 42,
            cursor: "pointer" as any,
          }}
        >
          <Repeat2 size={19} color={colors.textTertiary} strokeWidth={1.9} />
          {repostCount > 0 ? (
            <Text style={{ fontSize: 12, color: colors.textTertiary, marginLeft: 5, fontWeight: "600" }}>
              {repostCount}
            </Text>
          ) : null}
        </TouchableOpacity>
      )}

      <View style={{ flex: 1 }} />

      <TouchableOpacity
        onPress={(e) => {
          e.stopPropagation?.();
          onToggleSave();
        }}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={isSaved ? "Remove from saved" : "Save post"}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 10,
          minHeight: 42,
          cursor: "pointer" as any,
        }}
      >
        <Bookmark
          size={18}
          color={isSaved ? colors.brand : colors.textTertiary}
          fill={isSaved ? colors.brand : "transparent"}
          strokeWidth={1.9}
        />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={(e) => {
          e.stopPropagation?.();
          void handleShareLink();
        }}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Share post link"
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 10,
          minHeight: 42,
          cursor: "pointer" as any,
        }}
      >
        <ShareIcon size={18} color={colors.textTertiary} strokeWidth={1.9} />
      </TouchableOpacity>
    </View>
  );
}
