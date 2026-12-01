import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import {
  View,
  FlatList,
  RefreshControl,
  Text,
  ScrollView,
  Pressable,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import {
  BookOpen,
  FileText,
  FolderGit2,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  MessageSquare,
  PenLine,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react-native";
import HomeHeader from "../../src/components/HomeHeader";
import PostComposer from "../../src/components/PostComposer";
import PostCard from "../../src/components/PostCard";
import RepostCard from "../../src/components/RepostCard";
import Avatar from "../../src/components/Avatar";
import SnapRail from "../../src/components/snaps/SnapRail";
import SnapViewer from "../../src/components/snaps/SnapViewer";
import QuickSnapComposer from "../../src/components/snaps/QuickSnapComposer";
import { getSnapRail, type SnapGroup } from "../../src/lib/snaps";
import { usePrefetchImages } from "../../src/hooks/usePrefetchImages";
import { useAuth } from "../../src/contexts/AuthContext";
import { useTheme } from "../../src/contexts/ThemeContext";
import { useSettingsSidebar } from "../../src/contexts/SettingsSidebarContext";
import { useFocusEffect, useRouter } from "expo-router";
import { apiFetch, apiJson } from "../../src/lib/api";
import { onUnreadRefresh, onHomeRefresh } from "../../src/lib/realtime";

function rankFeedPosts<T extends { rawDate?: number; pinned?: boolean; likes?: number; comments?: number; repost_count?: number }>(
  items: T[]
): T[] {
  const now = Date.now();
  const pinned = items.filter((i) => Boolean(i.pinned)).sort((a, b) => (b.rawDate ?? 0) - (a.rawDate ?? 0));
  const rest = items
    .filter((i) => !i.pinned)
    .map((item) => {
      const ageHours = Math.max(0, (now - (item.rawDate ?? now)) / 3_600_000);
      const recency = 1 / (1 + ageHours / 18);
      const engagement = Math.min(
        0.35,
        ((item.likes ?? 0) + (item.comments ?? 0) * 2 + (item.repost_count ?? 0) * 2.5) * 0.03
      );
      const score = recency * 0.65 + engagement + Math.random() * 0.85;
      return { item, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
  return [...pinned, ...rest];
}
import {
  elevation,
  focusRing,
  RADIUS,
  SPACE,
  TYPE,
  type ThemeTokens,
} from "../../src/lib/tokens";
import StatusBadge from "../../src/components/admin/StatusBadge";
import { Skeleton } from "../../src/components/ui/Skeleton";
import EmptyState from "../../src/components/ui/EmptyState";
import IdentityBanner from "../../src/components/IdentityBanner";
import SuggestionCarousel from "../../src/components/SuggestionCarousel";
import { resolveFileUrl, resolveFileUrls } from "../../src/lib/files";
import { useFeedFilter, type FeedCategory } from "../../src/contexts/FeedFilterContext";
import { matchesFeedFilter } from "../../src/lib/feedFilters";

type FilterValue = FeedCategory;

const FILTER_COPY: Record<FilterValue, { title: string; body: string; icon: any }> = {
  all: {
    title: "The campus is quiet",
    body: "No posts yet. Be the first to share an update, a project, or a thesis.",
    icon: Sparkles,
  },
  websites: {
    title: "No websites yet",
    body: "Project links and live sites will collect here. Share the first one.",
    icon: Globe,
  },
  theses: {
    title: "The archive is waiting",
    body: "No theses have been deposited in this view. Help start the archive.",
    icon: BookOpen,
  },
  projects: {
    title: "No projects in this view",
    body: "Capstones and side projects will show up here as they are shared.",
    icon: FolderGit2,
  },
  discussions: {
    title: "No discussions yet",
    body: "Ask a question, share a thought, or start a conversation on campus.",
    icon: MessageSquare,
  },
};

function getInitials(name?: string | null) {
  if (!name) return "LC";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();
}


const FEED_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 20,
};

function mapFeedRow(row: any) {
  const authorName = row.author?.full_name || "Unknown Author";
  const baseItem: any = {
    id: row.id,
    author: {
      id: row.author_id,
      name: authorName,
      initials: getInitials(authorName),
      avatarColor: "#BFDBFE",
      avatarUrl: resolveFileUrl(row.author?.avatar_url),
      course: row.author?.department_name || "—",
      yearLevel: row.author?.year_level || "—",
    },
    title: row.title || "",
    description: row.content || row.description || "",
    content: row.content || undefined,
    type: row.type || "text",
    tags: row.technologies || row.tags || [],
    previewUrl: row.github_url || row.preview_url,
    imageUrl: resolveFileUrl(row.image_url) || undefined,
    image_urls: resolveFileUrls(row.image_urls || (row.image_url ? [row.image_url] : [])),
    preview_metadata: row.preview_metadata || null,
    likes: row.likes || 0,
    comments: row.comments || 0,
    createdAt: row.created_at && !Number.isNaN(new Date(row.created_at).getTime())
      ? new Date(row.created_at).toLocaleDateString()
      : "Just now",
    rawDate: row.created_at && !Number.isNaN(new Date(row.created_at).getTime())
      ? new Date(row.created_at).getTime()
      : Date.now(),
    isLiked: Boolean(row.is_liked),
    visibility: row.visibility,
    repost_count: row.repost_count || 0,
    allow_reposts: row.allow_reposts !== false,
    edited_at: row.edited_at || null,
    deleted_at: row.deleted_at || null,
    kind: row.kind || "post",
    author_department_id: row.author_department_id || null,
    author_course_id: row.author_course_id || null,
    repository_type: row.repository_type || null,
    repository_category: row.repository_category || null,
    live_url: row.live_url || null,
    attachments: Array.isArray(row.attachments)
      ? row.attachments.map((att: any) => ({
          ...att,
          url: resolveFileUrl(att.url || att.storage_key),
        }))
      : [],
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
  };

  if (row.kind === "repost" && row.repost) {
    const reposterName = row.reposter?.full_name || authorName;
    const repostTs = row.repost.created_at && !Number.isNaN(new Date(row.repost.created_at).getTime())
      ? new Date(row.repost.created_at).getTime()
      : baseItem.rawDate;
    baseItem.rawDate = repostTs;
    baseItem.repost = {
      id: row.repost.id,
      caption: row.repost.caption || undefined,
      created_at: row.repost.created_at,
      reposter: {
        id: row.reposter?.id || row.author_id,
        name: reposterName,
        initials: getInitials(reposterName),
        avatarColor: "#BFDBFE",
        avatarUrl: resolveFileUrl(row.reposter?.avatar_url),
        course: row.reposter?.department_name || "—",
        yearLevel: row.reposter?.year_level || "—",
      },
    };
  }

  return baseItem;
}

export default function HomeScreen() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const { openSettingsSidebar } = useSettingsSidebar();
  const isGuest = profile?.role === "guest";
  const { width } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === "web" && width >= 1200;
  const isWideWeb = Platform.OS === "web" && width >= 1600;

  const [posts, setPosts] = useState<any[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activePeers, setActivePeers] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { activeCategory: filter, setCategory: setFilter } = useFeedFilter();
  const loadedRef = useRef(false);

  const [snapGroups, setSnapGroups] = useState<SnapGroup[]>([]);
  const [snapsLoading, setSnapsLoading] = useState(false);
  const [snapComposerOpen, setSnapComposerOpen] = useState(false);
  const [activeSnapGroup, setActiveSnapGroup] = useState<SnapGroup | null>(null);

  const fetchSnapRail = useCallback(async () => {
    if (isGuest || !profile?.id) return;
    try {
      setSnapsLoading(true);
      const groups = await getSnapRail();
      setSnapGroups(groups);
    } catch (err) {
      console.error("Failed to load snap rail:", err);
    } finally {
      setSnapsLoading(false);
    }
  }, [isGuest, profile?.id]);

  const handlePostDeleted = useCallback((id: string | number) => {
    setPosts((prev) => prev.filter((p) => String(p.id) !== String(id)));
  }, []);

  const fetchActivePeers = useCallback(async () => {
    try {
      // No profile = not authenticated, use public endpoint
      if (!profile) {
        const rows = await apiJson<any[]>("/public/peers?limit=20");
        setActivePeers(rows);
        return;
      }
      const rows = isGuest
        ? await apiJson<any[]>("/public/peers?limit=20")
        : await apiJson<{ peer: any }[]>("/friends?limit=20");
      const list = Array.isArray(rows) ? rows.map((r: any) => r.peer ?? r).filter(Boolean) : [];
      setActivePeers(list.filter((p: any) => p.id !== profile?.id));
    } catch (e: any) {
      if (e?.status === 429) {
        console.warn("Rate limited loading peers, will retry later.");
      } else {
        console.error("Failed to load peers:", e);
      }
    }
  }, [isGuest, profile]);

  const fetchUnreadCount = useCallback(async () => {
    if (isGuest || !profile?.id) {
      setUnreadCount(0);
      return;
    }

    try {
      const res = await apiFetch("/conversations/unread-count");
      if (!res.ok) {
        setUnreadCount(0);
        return;
      }

      const data = await res.json();
      const next = Number(data?.unread);
      setUnreadCount(Number.isFinite(next) ? next : 0);
    } catch (err) {
      console.error("Failed to load unread count:", err);
    }
  }, [isGuest, profile?.id]);

  useEffect(() => {
    if (isGuest || !profile?.id) return;
    return onUnreadRefresh((newCount) => {
      if (typeof newCount === "number") {
        setUnreadCount(newCount);
      } else {
        void fetchUnreadCount();
      }
    });
  }, [isGuest, profile?.id, fetchUnreadCount]);

  const activeUser = profile;
  const activeName = activeUser?.full_name || (isGuest ? "Guest Visitor" : "You");

  const fetchUnifiedFeed = useCallback(async () => {
      if (!loadedRef.current) setLoading(true);
      setError("");
      let postItems: any[] = [];
      let postFailed = false;

      try {
        const res = await apiFetch("/posts?limit=15");
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (Array.isArray(data?.posts) ? data.posts : []);
          postItems = list.map(mapFeedRow);
          setNextCursor(data?.next_cursor ?? null);
        } else {
          postFailed = true;
          setNextCursor(null);
        }
      } catch (err) {
        postFailed = true;
        setNextCursor(null);
        console.error("Failed to load posts from SQL backend:", err);
      }

    if (postFailed) {
      setError("We couldn't reach the campus feed. Check your connection and try again.");
    }

    let unified = rankFeedPosts(postItems);

    if (filter && filter !== "all") {
      unified = unified.filter((item) => matchesFeedFilter(item, filter));
    }

    setPosts(unified);
    setLoading(false);
    loadedRef.current = true;
  }, [filter]);

  const loadMoreFeed = useCallback(async () => {
    if (!nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    try {
      const res = await apiFetch(`/posts?limit=15&cursor=${encodeURIComponent(nextCursor)}`);
      if (!res.ok) {
        setNextCursor(null);
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : (Array.isArray(data?.posts) ? data.posts : []);
      let nextItems = list.map(mapFeedRow);
      if (filter && filter !== "all") {
        nextItems = nextItems.filter((item: any) => matchesFeedFilter(item, filter));
      }
      setNextCursor(data?.next_cursor ?? null);
      if (nextItems.length > 0) {
        setPosts((prev) => {
          const seen = new Set(
            prev.map((p) => (p.kind === "repost" && p.repost?.id ? `repost-${p.repost.id}` : `post-${p.id}`))
          );
          const fresh = nextItems.filter((item: any) => {
            const k = item.kind === "repost" && item.repost?.id ? `repost-${item.repost.id}` : `post-${item.id}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
          return [...prev, ...rankFeedPosts(fresh)];
        });
      }
    } catch (err) {
      console.error("Failed to load more posts:", err);
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, loadingMore, loading, filter]);

  const isVerifiedUser =
    profile?.verification_status === "verified" ||
    profile?.verification_status === "approved";

  useFocusEffect(
    useCallback(() => {
      if (!isGuest && !isVerifiedUser) {
        void refreshProfile();
      }
      void fetchUnifiedFeed();
      void fetchActivePeers();
      void fetchUnreadCount();
      void fetchSnapRail();
    }, [isGuest, isVerifiedUser, refreshProfile, fetchUnifiedFeed, fetchActivePeers, fetchUnreadCount, fetchSnapRail])
  );

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 12000);
    return () => clearTimeout(timer);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchUnifiedFeed(), fetchActivePeers(), fetchUnreadCount(), fetchSnapRail()]);
    setRefreshing(false);
  }, [fetchUnifiedFeed, fetchActivePeers, fetchUnreadCount, fetchSnapRail]);

  const flatListRef = useRef<FlatList<any>>(null);

  useEffect(() => {
    return onHomeRefresh(() => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
      void onRefresh();
    });
  }, [onRefresh]);

  const emptyCopy = FILTER_COPY[filter];

  const goCreate = () => router.push("/create");

  // Prefetch images ahead of viewport scroll
  const prefetchImages = usePrefetchImages();
  const postsRef = useRef(posts);
  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  const handleViewableItemsChanged = useCallback(
    ({ viewableItems }: any) => {
      if (!viewableItems || viewableItems.length === 0) return;
      const lastVisibleIndex = viewableItems[viewableItems.length - 1]?.index ?? 0;
      const currentPosts = postsRef.current;
      const lookaheadItems = currentPosts.slice(lastVisibleIndex + 1, lastVisibleIndex + 7);
      const urlsToPrefetch: string[] = [];
      for (const p of lookaheadItems) {
        if (p.image_urls && p.image_urls.length > 0) {
          urlsToPrefetch.push(...p.image_urls);
        } else if (p.imageUrl) {
          urlsToPrefetch.push(p.imageUrl);
        }
        const authorAvatar = p.author?.avatarUrl || p.author?.avatar_url;
        if (authorAvatar) {
          urlsToPrefetch.push(authorAvatar);
        }
      }
      if (urlsToPrefetch.length > 0) {
        prefetchImages(urlsToPrefetch);
      }
    },
    [prefetchImages]
  );

  // Swipe from left edge (<45px) to right to open sidebar drawer
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const handleTouchStart = (e: any) => {
    const touch = e.nativeEvent?.touches?.[0] || e.nativeEvent;
    if (touch && touch.pageX < 45) {
      touchStartRef.current = { x: touch.pageX, y: touch.pageY };
    } else {
      touchStartRef.current = null;
    }
  };
  const handleTouchEnd = (e: any) => {
    if (!touchStartRef.current) return;
    const touch = e.nativeEvent?.changedTouches?.[0] || e.nativeEvent;
    if (touch) {
      const deltaX = touch.pageX - touchStartRef.current.x;
      const deltaY = Math.abs(touch.pageY - touchStartRef.current.y);
      if (deltaX > 40 && deltaY < 60) {
        openSettingsSidebar();
      }
    }
    touchStartRef.current = null;
  };

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.surfacePage }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <HomeHeader
        onMenuPress={openSettingsSidebar}
        unreadCount={unreadCount}
      />

      <View style={{ flex: 1, alignItems: "center" }}>
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: isWideWeb ? 860 : 760,
          }}
        >
          <FlatList
            ref={flatListRef}
            data={posts}
            keyExtractor={(item, idx) =>
              item.kind === "repost" && (item.repost as any)?.id
                ? `repost-${(item.repost as any).id}`
                : `post-${item.id}-${idx}`
            }
            removeClippedSubviews={Platform.OS === "android"}
            initialNumToRender={5}
            maxToRenderPerBatch={5}
            windowSize={7}
            updateCellsBatchingPeriod={50}
            onViewableItemsChanged={handleViewableItemsChanged}
            viewabilityConfig={FEED_VIEWABILITY_CONFIG}
            onEndReached={() => void loadMoreFeed()}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: SPACE.x5, alignItems: "center" }}>
                  <ActivityIndicator size="small" color={colors.action} />
                </View>
              ) : !nextCursor && posts.length > 0 ? (
                <View style={{ paddingVertical: SPACE.x5, alignItems: "center" }}>
                  <Text style={{ ...TYPE.caption, color: colors.textTertiary }}>
                    You&apos;re all caught up
                  </Text>
                </View>
              ) : undefined
            }
            renderItem={({ item, index }) => {
              const showSuggestions =
                !isGuest &&
                ((posts.length > 2 && index === 2) || (posts.length <= 2 && index === posts.length - 1));

              return (
                <View>
                  {item.kind === "repost" ? (
                    <RepostCard post={item} repostInfo={item.repost!} onDeleted={handlePostDeleted} />
                  ) : (
                    <PostCard post={item} onDeleted={handlePostDeleted} />
                  )}
                  {showSuggestions && <SuggestionCarousel />}
                </View>
              );
            }}
            contentContainerStyle={{
              flexGrow: 1,
              paddingTop: SPACE.x2,
              paddingBottom: 96,
            }}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View>
                <IdentityBanner />

                {!isGuest && (
                  <View style={{ marginHorizontal: SPACE.x4, marginBottom: SPACE.x3 }}>
                    <SnapRail
                      groups={snapGroups}
                      loading={snapsLoading}
                      onAddSnap={() => setSnapComposerOpen(true)}
                      onOpenGroup={(group) => setActiveSnapGroup(group)}
                    />
                  </View>
                )}

                {error ? (
                  <View
                    style={{
                      marginHorizontal: SPACE.x4,
                      marginBottom: SPACE.x3,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: SPACE.x3,
                      borderRadius: RADIUS.lg,
                      borderWidth: 1,
                      borderColor: colors.destructive,
                      backgroundColor: colors.destructiveSurface,
                      padding: SPACE.x3,
                    }}
                  >
                    <WifiOff size={17} color={colors.destructiveText} />
                    <Text
                      style={{ ...TYPE.caption, fontWeight: "600", color: colors.destructiveText, flex: 1 }}
                    >
                      {error}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Retry loading the feed"
                      onPress={() => void onRefresh()}
                      style={({ pressed }) => ({
                        minHeight: 32,
                        justifyContent: "center",
                        borderRadius: RADIUS.pill,
                        borderWidth: 1,
                        borderColor: colors.destructive,
                        paddingHorizontal: SPACE.x3,
                        opacity: pressed ? 0.8 : 1,
                      })}
                    >
                      <Text
                        style={{ ...TYPE.caption, fontWeight: "700", color: colors.destructiveText }}
                      >
                        Retry
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                <PostComposer
                  style={{ marginHorizontal: SPACE.x4, marginBottom: SPACE.x3 }}
                  onPressPrompt={() => goCreate()}
                />
              </View>
            }
            ListEmptyComponent={
              loading ? (
                <View style={{ paddingHorizontal: SPACE.x4, gap: SPACE.x3 }}>
                  {[0, 1, 2].map((index) => (
                    <View
                      key={index}
                      style={{
                        borderRadius: RADIUS.xl,
                        borderWidth: 1,
                        borderColor: colors.line,
                        backgroundColor: colors.panel,
                        padding: SPACE.x4,
                        gap: SPACE.x3,
                        ...elevation("sm", colors),
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x3 }}>
                        <Skeleton width={38} height={38} radius={19} />
                        <View style={{ flex: 1, gap: 6 }}>
                          <Skeleton width="45%" height={10} radius={5} />
                          <Skeleton width="28%" height={9} radius={5} />
                        </View>
                      </View>
                      <Skeleton width="88%" height={13} radius={6} />
                      <Skeleton width="70%" height={11} radius={6} />
                      <Skeleton height={120} radius={RADIUS.lg} />
                    </View>
                  ))}
                </View>
              ) : (
                <View
                  style={{
                    flexGrow: 1,
                    justifyContent: "center",
                    marginHorizontal: SPACE.x4,
                    borderRadius: RADIUS.xxl,
                    borderWidth: 1,
                    borderColor: colors.line,
                    backgroundColor: colors.panel,
                  }}
                >
                  <EmptyState
                    icon={error ? WifiOff : emptyCopy.icon}
                    tone={error ? "danger" : "brand"}
                    title={error ? "Nothing to show yet" : emptyCopy.title}
                    body={
                      error
                        ? "The feed could not load. Pull down to try again, or check your connection."
                        : emptyCopy.body
                    }
                    actionLabel={isGuest ? "Explore the repository" : "Share the first one"}
                    onAction={
                      isGuest ? () => router.push("/(tabs)/search") : goCreate
                    }
                  />
                </View>
              )
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.brandSolid]}
                tintColor={colors.brandSolid}
                progressBackgroundColor={colors.panel}
              />
            }
          />
        </View>
      </View>

      <QuickSnapComposer
        visible={snapComposerOpen}
        onClose={() => setSnapComposerOpen(false)}
        onCreated={() => void fetchSnapRail()}
      />

      <SnapViewer
        // Remount per group so playback and counters start at the first snap.
        key={activeSnapGroup?.author_id ?? "no-snap-group"}
        visible={Boolean(activeSnapGroup)}
        group={activeSnapGroup}
        onClose={() => setActiveSnapGroup(null)}
        onSnapDeleted={() => void fetchSnapRail()}
        onNextGroup={() => {
          if (!activeSnapGroup) return;
          const idx = snapGroups.findIndex((g) => g.author_id === activeSnapGroup.author_id);
          if (idx >= 0 && idx < snapGroups.length - 1) {
            setActiveSnapGroup(snapGroups[idx + 1]);
          } else {
            setActiveSnapGroup(null);
          }
        }}
        onPrevGroup={() => {
          if (!activeSnapGroup) return;
          const idx = snapGroups.findIndex((g) => g.author_id === activeSnapGroup.author_id);
          if (idx > 0) {
            setActiveSnapGroup(snapGroups[idx - 1]);
          }
        }}
      />
    </View>
  );
}
