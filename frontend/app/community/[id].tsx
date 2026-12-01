import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, Building2, Plus, Users } from "lucide-react-native";
import { useTheme } from "../../src/contexts/ThemeContext";
import { useAuth } from "../../src/contexts/AuthContext";
import { apiFetch, adaptPost } from "../../src/lib/api";
import { fetchDepartments } from "../../src/lib/catalog";
import type { Post } from "../../src/types";

type Department = Awaited<ReturnType<typeof fetchDepartments>>[number];
import { RADIUS, SPACE, TYPE } from "../../src/lib/tokens";
import PostCard from "../../src/components/PostCard";
import RepostCard from "../../src/components/RepostCard";

export default function DepartmentCommunityScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { profile, isGuest } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 900;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(
    id && id !== "all" ? String(id) : profile?.department_id || null
  );
  const [posts, setPosts] = useState<Post[]>([]);
  const [loadingDepts, setLoadingDepts] = useState(true);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Sync URL param changes
  useEffect(() => {
    if (id && id !== "all") {
      setSelectedDeptId(String(id));
    }
  }, [id]);

  // Load departments catalog
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchDepartments();
        if (cancelled) return;
        setDepartments(list);
        setSelectedDeptId((prev) => {
          if (prev && list.some((d) => d.id === prev)) return prev;
          if (profile?.department_id && list.some((d) => d.id === profile.department_id)) {
            return profile.department_id;
          }
          return list[0]?.id || null;
        });
      } catch (err) {
        console.error("Failed to load departments:", err);
      } finally {
        if (!cancelled) setLoadingDepts(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile?.department_id]);

  const activeDepartment = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) || null,
    [departments, selectedDeptId]
  );

  const loadDepartmentPosts = useCallback(
    async (deptId: string | null, isRefresh = false) => {
      if (!deptId) {
        setPosts([]);
        setLoadingPosts(false);
        setRefreshing(false);
        return;
      }
      if (!isRefresh) setLoadingPosts(true);
      try {
        const res = await apiFetch(`/posts?department_id=${deptId}&limit=30`);
        if (res.ok) {
          const data = await res.json();
          const rawList = Array.isArray(data)
            ? data
            : Array.isArray(data?.posts)
            ? data.posts
            : [];
          setPosts(rawList.map(adaptPost));
        } else {
          setPosts([]);
        }
      } catch (err) {
        console.error("Failed to load department posts:", err);
        setPosts([]);
      } finally {
        setLoadingPosts(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadDepartmentPosts(selectedDeptId);
  }, [selectedDeptId, loadDepartmentPosts]);

  const handleSelectDepartment = (deptId: string) => {
    setSelectedDeptId(deptId);
    if (Platform.OS === "web") {
      router.setParams({ id: deptId });
    }
  };

  const handlePostDeleted = (deletedId: string | number) => {
    setPosts((prev) => prev.filter((p) => p.id !== deletedId));
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surfacePage }]} edges={["top"]}>
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: colors.panel, borderBottomColor: colors.border },
        ]}
      >
        <View style={[styles.topBarInner, isDesktop ? { maxWidth: 780 } : undefined]}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={[styles.backBtn, { backgroundColor: colors.surfaceSunken }]}
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.topBarTitle, { color: colors.textPrimary }]}>
              Department Communities
            </Text>
            <Text style={[styles.topBarSub, { color: colors.textTertiary }]}>
              La Consolacion College Bacolod
            </Text>
          </View>
        </View>
      </View>

      <FlatList
        data={loadingPosts ? [] : posts}
        keyExtractor={(item, idx) =>
          item.kind === "repost" && (item.repost as any)?.id
            ? `repost-${(item.repost as any).id}`
            : `post-${item.id}-${idx}`
        }
        renderItem={({ item }) =>
          item.kind === "repost" && item.repost ? (
            <RepostCard post={item} repostInfo={item.repost as any} onDeleted={handlePostDeleted} />
          ) : (
            <PostCard post={item} onDeleted={handlePostDeleted} />
          )
        }
        contentContainerStyle={[
          styles.listContent,
          isDesktop ? { maxWidth: 780, width: "100%", alignSelf: "center" } : undefined,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDepartmentPosts(selectedDeptId, true);
            }}
            tintColor={colors.brand}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            {/* Department Switcher */}
            {!loadingDepts && departments.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.deptChipsRow}
              >
                {departments.map((dept) => {
                  const selected = dept.id === selectedDeptId;
                  return (
                    <TouchableOpacity
                      key={dept.id}
                      onPress={() => handleSelectDepartment(dept.id)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={`${dept.name} community`}
                      accessibilityState={{ selected }}
                      style={[
                        styles.deptChip,
                        {
                          backgroundColor: selected ? colors.brandSolid : colors.panel,
                          borderColor: selected ? colors.brandSolid : colors.border,
                        },
                      ]}
                    >
                      <Building2
                        size={14}
                        color={selected ? "#FFFFFF" : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.deptChipText,
                          { color: selected ? "#FFFFFF" : colors.textPrimary },
                        ]}
                      >
                        {dept.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {/* Active Department Hero Banner */}
            <View
              style={[
                styles.heroCard,
                { backgroundColor: colors.panel, borderColor: colors.border },
              ]}
            >
              <View style={styles.heroRow}>
                <View style={[styles.heroIcon, { backgroundColor: colors.brandWash }]}>
                  <Users size={24} color={colors.brand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
                    {activeDepartment?.name || "Department Community"}
                  </Text>
                  <Text style={[styles.heroDesc, { color: colors.textSecondary }]}>
                    Updates, projects, and discussions from {activeDepartment?.name || "this department"}.
                  </Text>
                </View>
              </View>

              {!isGuest && (
                <TouchableOpacity
                  onPress={() => router.push("/create")}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Share a post in community"
                  style={[styles.postBtn, { backgroundColor: colors.brandSolid }]}
                >
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.postBtnText}>New Post</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          loadingPosts || loadingDepts ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.brand} />
            </View>
          ) : (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.panel, borderColor: colors.border },
              ]}
            >
              <Building2 size={28} color={colors.textTertiary} />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                No posts in {activeDepartment?.name || "this community"} yet
              </Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                Be the first from {activeDepartment?.name || "your department"} to share an update or project.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  topBar: {
    borderBottomWidth: 1,
    paddingHorizontal: SPACE.x4,
    paddingVertical: SPACE.x3,
  },
  topBarInner: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.x3,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  topBarSub: {
    fontSize: 12,
  },
  listContent: {
    paddingBottom: SPACE.x10,
  },
  headerWrap: {
    paddingTop: SPACE.x3,
    paddingBottom: SPACE.x2,
  },
  deptChipsRow: {
    paddingHorizontal: SPACE.x4,
    gap: SPACE.x2,
    paddingBottom: SPACE.x3,
  },
  deptChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  deptChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  heroCard: {
    marginHorizontal: SPACE.x4,
    marginBottom: SPACE.x3,
    padding: SPACE.x4,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.x3,
    flexWrap: "wrap",
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.x3,
    flex: 1,
    minWidth: 220,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    ...TYPE.h2,
  },
  heroDesc: {
    fontSize: 13,
    marginTop: 2,
  },
  postBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  postBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: "center",
  },
  emptyCard: {
    marginHorizontal: SPACE.x4,
    padding: SPACE.x6,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: "center",
    gap: SPACE.x2,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: SPACE.x1,
    textAlign: "center",
  },
  emptySub: {
    fontSize: 13,
    textAlign: "center",
  },
});
