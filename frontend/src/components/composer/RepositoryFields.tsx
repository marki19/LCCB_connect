import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { Link2, Plus, X } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import type { RepositoryType } from "../../types";

export type RepositoryFieldValues = {
  title: string;
  technologies: string;
  githubUrl: string;
  liveUrl: string;
  attachedLinks?: string[];
  category: string;
};

type Props = {
  repositoryType: RepositoryType;
  values: RepositoryFieldValues;
  onChange: (fields: Partial<RepositoryFieldValues>) => void;
  onTypeChange: (type: RepositoryType) => void;
};

const SUBTYPES: { key: RepositoryType; label: string }[] = [
  { key: "project", label: "Project" },
  { key: "capstone", label: "Capstone" },
  { key: "thesis", label: "Thesis / Research" },
];

const THESIS_CATEGORIES = [
  "Thesis",
  "Capstone",
  "Dissertation",
  "Research Paper",
  "Case Study",
];

export default function RepositoryFields({
  repositoryType,
  values,
  onChange,
  onTypeChange,
}: Props) {
  const { colors } = useTheme();
  const [linkDraft, setLinkDraft] = useState("");
  const attachedLinks = values.attachedLinks ?? [];

  const handleAddLink = () => {
    const raw = linkDraft.trim();
    if (!raw || attachedLinks.length >= 5) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (!attachedLinks.includes(normalized)) {
      const next = [...attachedLinks, normalized];
      onChange({
        attachedLinks: next,
        githubUrl: next[0] || "",
        liveUrl: next[1] || next[0] || "",
      });
    }
    setLinkDraft("");
  };

  const handleRemoveLink = (idx: number) => {
    const next = attachedLinks.filter((_, i) => i !== idx);
    onChange({
      attachedLinks: next,
      githubUrl: next[0] || "",
      liveUrl: next[1] || next[0] || "",
    });
  };

  return (
    <View style={styles.container}>
      {/* Subtype selector pills */}
      <View style={styles.pillRow}>
        {SUBTYPES.map((sub) => {
          const active = repositoryType === sub.key;
          return (
            <TouchableOpacity
              key={sub.key}
              onPress={() => onTypeChange(sub.key)}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? colors.action : colors.surfaceSunken,
                  borderColor: active ? colors.action : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: active ? "#FFFFFF" : colors.textSecondary },
                ]}
              >
                {sub.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Title */}
      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Title *</Text>
        <TextInput
          placeholder={
            repositoryType === "thesis"
              ? "Thesis title"
              : repositoryType === "capstone"
              ? "Capstone title"
              : "Project title"
          }
          placeholderTextColor={colors.textTertiary}
          value={values.title}
          onChangeText={(title) => onChange({ title })}
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceSunken,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />
      </View>

      {/* Tools or skills */}
      {repositoryType !== "thesis" && (
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            Tools or skills (optional)
          </Text>
          <TextInput
            placeholder="e.g. React, Figma, AutoCAD"
            placeholderTextColor={colors.textTertiary}
            value={values.technologies}
            onChangeText={(technologies) => onChange({ technologies })}
            style={[
              styles.input,
              {
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
        </View>
      )}

      {/* Attach Links (max 5) */}
      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Attach links (optional · {attachedLinks.length}/5)
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TextInput
            placeholder="https://..."
            placeholderTextColor={colors.textTertiary}
            value={linkDraft}
            onChangeText={setLinkDraft}
            onSubmitEditing={handleAddLink}
            editable={attachedLinks.length < 5}
            autoCapitalize="none"
            keyboardType="url"
            returnKeyType="done"
            style={[
              styles.input,
              {
                flex: 1,
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
          <TouchableOpacity
            onPress={handleAddLink}
            disabled={!linkDraft.trim() || attachedLinks.length >= 5}
            style={{
              height: 40,
              paddingHorizontal: 14,
              borderRadius: 10,
              backgroundColor:
                linkDraft.trim() && attachedLinks.length < 5
                  ? colors.action
                  : colors.surfaceSunken,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Plus
              size={15}
              color={
                linkDraft.trim() && attachedLinks.length < 5
                  ? "#FFFFFF"
                  : colors.textTertiary
              }
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color:
                  linkDraft.trim() && attachedLinks.length < 5
                    ? "#FFFFFF"
                    : colors.textTertiary,
              }}
            >
              Add
            </Text>
          </TouchableOpacity>
        </View>

        {attachedLinks.length > 0 && (
          <View style={{ gap: 6, marginTop: 8 }}>
            {attachedLinks.map((url, idx) => (
              <View
                key={`${url}-${idx}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceSunken,
                }}
              >
                <Link2 size={14} color={colors.action} />
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, fontSize: 12.5, color: colors.textPrimary }}
                >
                  {url}
                </Text>
                <TouchableOpacity
                  onPress={() => handleRemoveLink(idx)}
                  hitSlop={6}
                  accessibilityLabel={`Remove link ${url}`}
                >
                  <X size={14} color={colors.textTertiary} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Category selector for Thesis */}
      {repositoryType === "thesis" && (
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Category</Text>
          <View style={styles.categoryRow}>
            {THESIS_CATEGORIES.map((cat) => {
              const active = values.category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => onChange({ category: cat })}
                  style={[
                    styles.categoryPill,
                    {
                      backgroundColor: active ? colors.actionSurface : colors.surfaceSunken,
                      borderColor: active ? colors.action : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: active ? "700" : "500",
                      color: active ? colors.action : colors.textSecondary,
                    }}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Category / Department / Field for Capstone */}
      {repositoryType === "capstone" && (
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Program / Field</Text>
          <TextInput
            placeholder="e.g. Architecture, BSIT, Nursing"
            placeholderTextColor={colors.textTertiary}
            value={values.category}
            onChangeText={(category) => onChange({ category })}
            style={[
              styles.input,
              {
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  pillRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  fieldGroup: {
    marginBottom: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  categoryRow: {
    flexDirection: "row",
    gap: 8,
  },
  categoryPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
});
