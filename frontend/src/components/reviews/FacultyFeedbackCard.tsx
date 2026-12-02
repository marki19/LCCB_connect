import React, { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Award, ChevronDown, ChevronUp, ShieldCheck, Star } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { RADIUS, SPACE, TYPE } from "../../lib/tokens";
import { type ThesisReview, type ThesisReviewSummary } from "../../lib/thesisReviews";

export function DepartmentEndorsementBadge({
  departmentName,
}: {
  departmentName?: string | null;
}) {
  const { colors } = useTheme();
  const dept = departmentName ? `${departmentName} Department` : "Department";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 6,
        paddingHorizontal: SPACE.x3,
        paddingVertical: 5,
        borderRadius: RADIUS.pill,
        backgroundColor: colors.successSurface,
        borderWidth: 1,
        borderColor: colors.success,
        marginBottom: SPACE.x3,
      }}
    >
      <Award size={14} color={colors.successText} />
      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.successText }}>
        Endorsed by the {dept}
      </Text>
    </View>
  );
}

export default function FacultyFeedbackCard({
  reviews,
  summary,
}: {
  reviews: ThesisReview[];
  summary?: ThesisReviewSummary | null;
}) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(reviews.length > 0);

  useEffect(() => {
    if (reviews.length > 0) setExpanded(true);
  }, [reviews.length]);

  const count = summary?.review_count ?? reviews.length;
  const mean = summary?.mean_rating;

  return (
    <View
      style={{
        marginBottom: SPACE.x4,
        borderRadius: RADIUS.lg,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.surfaceSunken,
        overflow: "hidden",
      }}
    >
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Toggle Faculty Feedback"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: SPACE.x4,
          paddingVertical: SPACE.x3,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x2, flex: 1 }}>
          <ShieldCheck size={17} color={colors.brand} />
          <Text style={{ ...TYPE.bodyStrong, fontSize: 14, color: colors.ink }}>
            Faculty Feedback
          </Text>
          {count > 0 && mean != null ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: RADIUS.pill,
                backgroundColor: colors.primarySurface,
              }}
            >
              <Star size={11} color={colors.brand} fill={colors.brand} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.brand }}>
                {Number(mean).toFixed(2)} ({count})
              </Text>
            </View>
          ) : null}
        </View>
        {expanded ? (
          <ChevronUp size={18} color={colors.inkSoft} />
        ) : (
          <ChevronDown size={18} color={colors.inkSoft} />
        )}
      </Pressable>

      {expanded ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.line,
            padding: SPACE.x4,
            gap: SPACE.x3,
          }}
        >
          {reviews.length === 0 ? (
            <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>
              No faculty review yet.
            </Text>
          ) : (
            reviews.map((rev) => (
              <View
                key={rev.id}
                style={{
                  backgroundColor: colors.panel,
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: colors.line,
                  padding: SPACE.x3,
                  gap: SPACE.x2,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ ...TYPE.bodyStrong, fontSize: 13, color: colors.ink }}>
                      {rev.reviewer_name || rev.reviewer_username || "Faculty Reviewer"}
                    </Text>
                    {rev.reviewer_department ? (
                      <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>
                        {rev.reviewer_department}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Star size={13} color={colors.brand} fill={colors.brand} />
                    <Text style={{ ...TYPE.bodyStrong, fontSize: 13, color: colors.brand }}>
                      {Number(rev.rating).toFixed(2)} / 5
                    </Text>
                  </View>
                </View>

                <Text style={{ ...TYPE.body, fontSize: 13, lineHeight: 20, color: colors.ink }}>
                  {rev.opinion}
                </Text>

                {rev.recommendations ? (
                  <View style={{ paddingTop: 4 }}>
                    <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.inkFaint }}>
                      Recommendations
                    </Text>
                    <Text style={{ ...TYPE.body, fontSize: 13, lineHeight: 19, color: colors.inkSoft }}>
                      {rev.recommendations}
                    </Text>
                  </View>
                ) : null}

                {rev.suggestions ? (
                  <View style={{ paddingTop: 4 }}>
                    <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.inkFaint }}>
                      Suggestions
                    </Text>
                    <Text style={{ ...TYPE.body, fontSize: 13, lineHeight: 19, color: colors.inkSoft }}>
                      {rev.suggestions}
                    </Text>
                  </View>
                ) : null}

                {rev.side_notes ? (
                  <View style={{ paddingTop: 4 }}>
                    <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.inkFaint }}>
                      Side Notes
                    </Text>
                    <Text style={{ ...TYPE.body, fontSize: 13, lineHeight: 19, color: colors.inkSoft }}>
                      {rev.side_notes}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}
