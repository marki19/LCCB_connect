import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Platform,
  StatusBar,
  useWindowDimensions,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookOpen, Search as SearchIcon, Building2, X } from "lucide-react-native";
import { useTheme } from "../../src/contexts/ThemeContext";
import { apiFetch, searchEverything } from "../../src/lib/api";
import { fetchDepartments } from "../../src/lib/catalog";
import type { Department } from "../../src/types";
import { RADIUS, SPACE } from "../../src/lib/tokens";
import { ListRowSkeleton } from "../../src/components/ui/SkeletonLoaders";
import ThesisRepositoryCard, { type ThesisRepositoryItem } from "../../src/components/ThesisRepositoryCard";

const REPOSITORY_CATEGORIES = ["All", "Undergraduate Capstone", "Graduate Dissertation"] as const;

export default function RepositoriesScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 768;
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0
  );

  const [items, setItems] = useState<ThesisRepositoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    fetchDepartments()
      .then(setDepartments)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadRepository = useCallback(async () => {
    const currentReq = requestId.current + 1;
    requestId.current = currentReq;
    try {
      setLoading(true);
      if (debouncedQuery) {
        const res = await searchEverything(debouncedQuery, "theses", 40);
        if (currentReq !== requestId.current) return;
        let list: ThesisRepositoryItem[] = res.theses || [];
        if (selectedCategory !== "All") {
          list = list.filter((t) => (t.category || t.repository_category) === selectedCategory);
        }
        if (selectedDeptId) {
          const deptName = departments.find((d) => d.id === selectedDeptId)?.name;
          if (deptName) {
            list = list.filter(
              (t) =>
                t.uploader?.department_name === deptName ||
                t.department === deptName
            );
          }
        }
        setItems(list);
      } else {
        const params = new URLSearchParams();
        params.set("limit", "40");
        params.set("kind", "repository");
        params.set("repository_type", "thesis");
        if (selectedCategory !== "All") {
          params.set("repository_category", selectedCategory);
        }
        if (selectedDeptId) {
          params.set("department_id", selectedDeptId);
        }
        const res = await apiFetch(`/posts?${params.toString()}`);
        if (currentReq !== requestId.current) return;
        if (res.ok) {
          const data = await res.json();
          const raw = Array.isArray(data) ? data : data.posts || [];
          setItems(
            raw.map((p: any) => ({
              ...p,
              abstract: p.abstract || p.content,
              category: p.category || p.repository_category,
              pdf_url:
                p.attachments?.find((a: any) => a.mime_type === "application/pdf")?.storage_key ||
                p.pdf_url,
            }))
          );
        }
      }
    } catch (err) {
      console.error("Failed to load repository items:", err);
    } finally {
      if (currentReq === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [debouncedQuery, selectedCategory, selectedDeptId, departments]);

  useEffect(() => {
    loadRepository();
  }, [loadRepository]);

  const onRefresh = () => {
    setRefreshing(true);
    loadRepository();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.surfacePage }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            paddingTop: isDesktop ? 16 : topInset + 12,
          },
        ]}
      >
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconCircle, { backgroundColor: colors.surfaceSunken }]}>
            <BookOpen size={22} color={colors.action} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              Repositories
            </Text>
            <Text style={[styles.headerSubtitle, { color: colors.textTertiary }]}>
              Search theses, capstones, and academic manuscripts
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.searchBar,
            { backgroundColor: colors.surfaceSunken, borderColor: colors.border },
          ]}
        >
          <SearchIcon size={18} color={colors.textTertiary} style={{ marginRight: 10 }} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search repository titles, abstracts, authors..."
            placeholderTextColor={colors.textTertiary}
            style={[styles.searchInput, { color: colors.textPrimary }]}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => setSearchQuery("")}
              accessibilityRole="button"
              accessibilityLabel="Clear repository search"
            >
              <X size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filtersScroll}
          contentContainerStyle={styles.filtersRow}
        >
          {REPOSITORY_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.action : colors.surfaceSunken,
                    borderColor: active ? colors.action : colors.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: active ? "#FFFFFF" : colors.textPrimary },
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}

          {departments.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                if (!selectedDeptId) {
                  setSelectedDeptId(departments[0]?.id || null);
                } else {
                  const idx = departments.findIndex((d) => d.id === selectedDeptId);
                  if (idx >= 0 && idx + 1 < departments.length) {
                    setSelectedDeptId(departments[idx + 1].id);
                  } else {
                    setSelectedDeptId(null);
                  }
                }
              }}
              style={[
                styles.filterPill,
                {
                  backgroundColor: selectedDeptId ? colors.brandSolid : colors.surfaceSunken,
                  borderColor: selectedDeptId ? colors.brandSolid : colors.border,
                },
              ]}
              accessibilityRole="button"
            >
              <Building2
                size={14}
                color={selectedDeptId ? "#FFFFFF" : colors.textSecondary}
                style={{ marginRight: 5 }}
              />
              <Text
                style={[
                  styles.filterPillText,
                  { color: selectedDeptId ? "#FFFFFF" : colors.textPrimary },
                ]}
              >
                {selectedDeptId
                  ? departments.find((d) => d.id === selectedDeptId)?.name || "Department"
                  : "All Departments"}
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>

      {loading && !refreshing ? (
        <View style={{ flex: 1, paddingTop: SPACE.x2 }}>
          <ListRowSkeleton count={5} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <ThesisRepositoryCard item={item} />}
          contentContainerStyle={[
            styles.listContent,
            items.length === 0 && { flex: 1, justifyContent: "center" },
          ]}
          refreshing={refreshing}
          onRefresh={onRefresh}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.surfaceSunken }]}>
                <BookOpen size={34} color={colors.textTertiary} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                No repository manuscripts found
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.textTertiary }]}>
                Try adjusting your search query or category filter.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACE.x4,
    paddingBottom: SPACE.x3,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 12,
  },
  headerIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    height: 42,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    height: "100%",
  },
  filtersScroll: {
    flexGrow: 0,
  },
  filtersRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingRight: SPACE.x2,
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  listContent: {
    padding: SPACE.x4,
    paddingBottom: 100,
  },
  emptyContainer: {
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 6,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13.5,
    textAlign: "center",
    lineHeight: 20,
  },
});
