import React, { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, useWindowDimensions } from "react-native";
import { Award, Star, X } from "lucide-react-native";
import Modal from "../ui/Modal";
import Button, { IconButton } from "../ui/Button";
import { useTheme } from "../../contexts/ThemeContext";
import { RADIUS, SPACE, TYPE } from "../../lib/tokens";
import {
  upsertThesisReview,
  deleteThesisReview,
  type ThesisReview,
} from "../../lib/thesisReviews";

type Props = {
  visible: boolean;
  postId: string;
  postTitle?: string | null;
  existingReview?: ThesisReview | null;
  onClose: () => void;
  onSaved: () => void;
};

export default function ThesisReviewModal({
  visible,
  postId,
  postTitle,
  existingReview,
  onClose,
  onSaved,
}: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 640;

  const [rating, setRating] = useState<number>(4);
  const [opinion, setOpinion] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [suggestions, setSuggestions] = useState("");
  const [sideNotes, setSideNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (existingReview) {
      setRating(Math.min(5, Math.max(1, Math.round(existingReview.rating || 4))));
      setOpinion(existingReview.opinion || "");
      setRecommendations(existingReview.recommendations || "");
      setSuggestions(existingReview.suggestions || "");
      setSideNotes(existingReview.side_notes || "");
    } else {
      setRating(4);
      setOpinion("");
      setRecommendations("");
      setSuggestions("");
      setSideNotes("");
    }
  }, [visible, existingReview]);

  const trimmedOpinion = opinion.trim();
  const canSave = trimmedOpinion.length >= 20 && trimmedOpinion.length <= 2000 && !submitting;

  const handleSave = async () => {
    if (!canSave) {
      setError("Please enter an academic opinion of at least 20 characters.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await upsertThesisReview(postId, {
        rating,
        opinion: trimmedOpinion,
        recommendations: recommendations.trim() || undefined,
        suggestions: suggestions.trim() || undefined,
        side_notes: sideNotes.trim() || undefined,
      });
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message || "Failed to save thesis review.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!existingReview || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await deleteThesisReview(postId, existingReview.id);
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message || "Failed to delete thesis review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={() => {
        if (!submitting) onClose();
      }}
      maxWidth={780}
      accessibilityLabel="Faculty Thesis Review"
    >
      <View style={{ padding: SPACE.x5, maxHeight: "90%" as any }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: SPACE.x3,
          }}
        >
          <View style={{ flex: 1, paddingRight: SPACE.x3 }}>
            <Text style={{ ...TYPE.h2, color: colors.ink }}>
              {existingReview ? "Edit Faculty Review" : "Faculty Thesis Review"}
            </Text>
            {postTitle ? (
              <Text numberOfLines={1} style={{ ...TYPE.caption, color: colors.inkFaint, marginTop: 2 }}>
                {postTitle}
              </Text>
            ) : null}
          </View>
          <IconButton icon={X} label="Close review form" variant="ghost" onPress={onClose} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 540 }}>
          <View style={{ gap: SPACE.x3 }}>
            {/* General Star Rating */}
            <View
              style={{
                backgroundColor: colors.surfaceSunken,
                borderRadius: RADIUS.lg,
                borderWidth: 1,
                borderColor: colors.line,
                padding: SPACE.x4,
                gap: SPACE.x2,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ ...TYPE.bodyStrong, fontSize: 14, color: colors.ink }}>
                  Overall Review Rating
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Award size={14} color={rating >= 4 ? colors.successText : colors.inkFaint} />
                  <Text
                    style={{
                      ...TYPE.caption,
                      fontWeight: "700",
                      color: rating >= 4 ? colors.successText : colors.inkSoft,
                    }}
                  >
                    {rating >= 4 ? `${rating} / 5 · Endorses thesis` : `${rating} / 5 (4+ endorses thesis)`}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 10 }}>
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = n <= rating;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setRating(n)}
                      accessibilityRole="button"
                      accessibilityLabel={`Rate ${n} of 5 stars`}
                      style={{
                        flex: 1,
                        height: 42,
                        borderRadius: RADIUS.md,
                        borderWidth: 1,
                        borderColor: active ? colors.brand : colors.border,
                        backgroundColor: active ? colors.primarySurface : colors.surface,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <Star
                        size={16}
                        color={active ? colors.brand : colors.inkFaint}
                        fill={active ? colors.brand : "transparent"}
                      />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "700",
                          color: active ? colors.brand : colors.inkSoft,
                        }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* General Opinion */}
            <View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                <Text style={{ ...TYPE.bodyStrong, fontSize: 13, color: colors.ink }}>
                  Opinion & General Remarks *
                </Text>
                <Text
                  style={{
                    ...TYPE.caption,
                    color: trimmedOpinion.length < 20 ? colors.warningText : colors.inkFaint,
                  }}
                >
                  {trimmedOpinion.length}/2000 (min 20)
                </Text>
              </View>
              <TextInput
                value={opinion}
                onChangeText={setOpinion}
                multiline
                numberOfLines={3}
                placeholder="Write your overall academic opinion (minimum 20 characters)..."
                placeholderTextColor={colors.inkFaint}
                style={{
                  minHeight: 88,
                  textAlignVertical: "top",
                  borderRadius: RADIUS.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceSunken,
                  padding: SPACE.x3,
                  fontSize: 14,
                  color: colors.ink,
                }}
              />
            </View>

            {/* Recommendations, Suggestions, Side Notes */}
            <View style={{ flexDirection: isWide ? "row" : "column", gap: SPACE.x3 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.bodyStrong, fontSize: 13, color: colors.ink, marginBottom: 6 }}>
                  Recommendations
                </Text>
                <TextInput
                  value={recommendations}
                  onChangeText={setRecommendations}
                  multiline
                  numberOfLines={3}
                  placeholder="Recommended revisions or next steps..."
                  placeholderTextColor={colors.inkFaint}
                  style={{
                    minHeight: 84,
                    textAlignVertical: "top",
                    borderRadius: RADIUS.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceSunken,
                    padding: SPACE.x3,
                    fontSize: 13,
                    color: colors.ink,
                  }}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.bodyStrong, fontSize: 13, color: colors.ink, marginBottom: 6 }}>
                  Suggestions
                </Text>
                <TextInput
                  value={suggestions}
                  onChangeText={setSuggestions}
                  multiline
                  numberOfLines={3}
                  placeholder="Ideas to strengthen methodology or UI..."
                  placeholderTextColor={colors.inkFaint}
                  style={{
                    minHeight: 84,
                    textAlignVertical: "top",
                    borderRadius: RADIUS.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceSunken,
                    padding: SPACE.x3,
                    fontSize: 13,
                    color: colors.ink,
                  }}
                />
              </View>
            </View>

            <View>
              <Text style={{ ...TYPE.bodyStrong, fontSize: 13, color: colors.ink, marginBottom: 6 }}>
                Side Notes
              </Text>
              <TextInput
                value={sideNotes}
                onChangeText={setSideNotes}
                multiline
                numberOfLines={2}
                placeholder="Additional observations or defense reminders..."
                placeholderTextColor={colors.inkFaint}
                style={{
                  minHeight: 68,
                  textAlignVertical: "top",
                  borderRadius: RADIUS.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceSunken,
                  padding: SPACE.x3,
                  fontSize: 13,
                  color: colors.ink,
                }}
              />
            </View>

            {error ? (
              <Text style={{ ...TYPE.caption, color: colors.destructiveText, fontWeight: "600" }}>
                {error}
              </Text>
            ) : null}
          </View>
        </ScrollView>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: SPACE.x2,
            marginTop: SPACE.x4,
            paddingTop: SPACE.x3,
            borderTopWidth: 1,
            borderTopColor: colors.line,
          }}
        >
          {existingReview ? (
            <Button
              label="Delete"
              variant="danger"
              onPress={() => void handleDelete()}
              disabled={submitting}
            />
          ) : (
            <View />
          )}
          <View style={{ flexDirection: "row", gap: SPACE.x2 }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} disabled={submitting} />
            <Button
              label={existingReview ? "Save changes" : "Submit review"}
              onPress={() => void handleSave()}
              loading={submitting}
              disabled={!canSave}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
