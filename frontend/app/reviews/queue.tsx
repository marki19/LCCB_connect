import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, ArrowUpRight, Award, BookOpen, CheckCircle2, Clock, RefreshCw, Star } from "lucide-react-native";
import { useTheme } from "../../src/contexts/ThemeContext";
import { safeBack } from "../../src/lib/navigation";
import { RADIUS, SPACE, TYPE } from "../../src/lib/tokens";
import {
  getFacultyReviewQueue,
  type ThesisReview,
  type ThesisReviewQueueItem,
} from "../../src/lib/thesisReviews";
import Button, { IconButton } from "../../src/components/ui/Button";
import ThesisReviewModal from "../../src/components/reviews/ThesisReviewModal";

export default function FacultyReviewQueueScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [items, setItems] = useState<ThesisReviewQueueItem[]>([]);
  const [filter, setFilter] = useState<"all" | "pending" | "reviewed">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<ThesisReviewQueueItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getFacultyReviewQueue(50);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (e: any) {
      setError(e?.message || "Could not load faculty review queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const reviewed = items.filter((i) => Boolean(i.my_review_id)).length;
    return { all: items.length, pending: items.length - reviewed, reviewed };
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === "pending") return items.filter((i) => !i.my_review_id);
    if (filter === "reviewed") return items.filter((i) => Boolean(i.my_review_id));
    return items;
  }, [items, filter]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfacePage }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: SPACE.x4,
          paddingVertical: SPACE.x3,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          backgroundColor: colors.panel,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x2 }}>
          <IconButton icon={ArrowLeft} label="Back" variant="ghost" onPress={() => safeBack("/(tabs)/")} />
          <View>
            <Text style={{ ...TYPE.h2, color: colors.ink }}>Thesis Review Queue</Text>
            <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>
              Review department theses and track your submitted opinions
            </Text>
          </View>
        </View>
        <IconButton icon={RefreshCw} label="Refresh queue" variant="ghost" onPress={() => void load()} />
      </View>

      <ScrollView contentContainerStyle={{ padding: SPACE.x5, maxWidth: 820, width: "100%", alignSelf: "center", gap: SPACE.x3 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(
            [
              { key: "all", label: `All (${counts.all})` },
              { key: "pending", label: `Needs review (${counts.pending})` },
              { key: "reviewed", label: `Reviewed (${counts.reviewed})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setFilter(tab.key)}
                style={{
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  borderColor: active ? colors.brand : colors.border,
                  backgroundColor: active ? colors.primarySurface : colors.surface,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: active ? colors.brand : colors.inkSoft }}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? (
          <View
            style={{
              padding: SPACE.x4,
              borderRadius: RADIUS.lg,
              borderWidth: 1,
              borderColor: colors.destructive,
              backgroundColor: colors.destructiveSurface,
            }}
          >
            <Text style={{ color: colors.destructiveText, fontWeight: "600" }}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={{ paddingVertical: 64, alignItems: "center" }}>
            <ActivityIndicator size="large" color={colors.brand} />
          </View>
        ) : filtered.length === 0 ? (
          <View
            style={{
              paddingVertical: 64,
              alignItems: "center",
              borderRadius: RADIUS.xl,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.panel,
            }}
          >
            <CheckCircle2 size={32} color={colors.success} />
            <Text style={{ ...TYPE.bodyStrong, color: colors.ink, marginTop: SPACE.x3 }}>
              {filter === "reviewed" ? "No reviewed theses yet" : "All caught up!"}
            </Text>
            <Text style={{ ...TYPE.caption, color: colors.inkFaint, marginTop: 4 }}>
              {filter === "reviewed"
                ? "Theses you rate and comment on will appear marked here."
                : "No theses in this view."}
            </Text>
          </View>
        ) : (
          filtered.map((item) => {
            const isReviewed = Boolean(item.my_review_id);
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setSelectedItem(item)}
                activeOpacity={0.85}
                style={{
                  borderRadius: RADIUS.lg,
                  borderWidth: 1,
                  borderColor: isReviewed ? colors.success : colors.line,
                  backgroundColor: colors.panel,
                  padding: SPACE.x4,
                  gap: SPACE.x2,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                        borderRadius: RADIUS.pill,
                        backgroundColor: isReviewed ? colors.successSurface : colors.warningSurface,
                      }}
                    >
                      {isReviewed ? (
                        <CheckCircle2 size={12} color={colors.successText} />
                      ) : (
                        <Clock size={12} color={colors.warningText} />
                      )}
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: isReviewed ? colors.successText : colors.warningText,
                        }}
                      >
                        {isReviewed ? "Reviewed" : "Needs review"}
                      </Text>
                    </View>

                    {isReviewed && item.my_rating != null ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Star size={12} color={colors.brand} fill={colors.brand} />
                        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.brand }}>
                          {Number(item.my_rating).toFixed(2)} / 5
                        </Text>
                      </View>
                    ) : null}

                    {item.my_endorsed ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Award size={12} color={colors.successText} />
                        <Text style={{ fontSize: 11, fontWeight: "700", color: colors.successText }}>
                          Endorsed
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <BookOpen size={13} color={colors.inkFaint} />
                    <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>
                      {item.department_name || "Thesis"} · {new Date(item.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                </View>

                <Text style={{ ...TYPE.h2, fontSize: 16, color: colors.ink }}>
                  {item.title || "Untitled Thesis"}
                </Text>

                {item.content ? (
                  <Text numberOfLines={2} style={{ ...TYPE.body, fontSize: 13, color: colors.inkSoft }}>
                    {item.content}
                  </Text>
                ) : null}

                {isReviewed && item.my_opinion ? (
                  <View
                    style={{
                      marginTop: 4,
                      padding: SPACE.x3,
                      borderRadius: RADIUS.md,
                      backgroundColor: colors.surfaceSunken,
                      borderWidth: 1,
                      borderColor: colors.line,
                    }}
                  >
                    <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.inkFaint, marginBottom: 2 }}>
                      Your opinion
                    </Text>
                    <Text numberOfLines={2} style={{ ...TYPE.caption, color: colors.ink }}>
                      {item.my_opinion}
                    </Text>
                  </View>
                ) : null}

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 8,
                    marginTop: 4,
                    paddingTop: SPACE.x2,
                    borderTopWidth: 1,
                    borderTopColor: colors.line,
                  }}
                >
                  <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>
                    By {item.author_name || item.author_username || "Student"}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation?.();
                        router.push(`/post/${item.id}` as any);
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.md,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSunken,
                      }}
                    >
                      <ArrowUpRight size={13} color={colors.inkSoft} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.inkSoft }}>
                        Read thesis
                      </Text>
                    </TouchableOpacity>
                    <Button
                      label={isReviewed ? "Edit review" : "Review"}
                      size="sm"
                      onPress={() => setSelectedItem(item)}
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {selectedItem ? (
        <ThesisReviewModal
          visible={Boolean(selectedItem)}
          postId={selectedItem.id}
          postTitle={selectedItem.title}
          existingReview={
            selectedItem.my_review_id
              ? ({
                  id: selectedItem.my_review_id,
                  post_id: selectedItem.id,
                  reviewer_id: "",
                  functional_suitability: selectedItem.my_functional_suitability ?? 4,
                  reliability: selectedItem.my_reliability ?? 4,
                  usability: selectedItem.my_usability ?? 4,
                  security: selectedItem.my_security ?? 4,
                  maintainability: selectedItem.my_maintainability ?? 4,
                  rating: selectedItem.my_rating ?? 4,
                  endorsed: Boolean(selectedItem.my_endorsed),
                  opinion: selectedItem.my_opinion ?? "",
                  recommendations: selectedItem.my_recommendations ?? "",
                  suggestions: selectedItem.my_suggestions ?? "",
                  side_notes: selectedItem.my_side_notes ?? "",
                  created_at: selectedItem.my_reviewed_at ?? "",
                  updated_at: selectedItem.my_reviewed_at ?? "",
                } satisfies ThesisReview)
              : null
          }
          onClose={() => setSelectedItem(null)}
          onSaved={() => void load()}
        />
      ) : null}
    </SafeAreaView>
  );
}
