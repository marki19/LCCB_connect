import React from "react";
import { View, Text, TouchableOpacity, Linking, Alert, StyleSheet } from "react-native";
import { BookOpen, ExternalLink } from "lucide-react-native";
import { useTheme } from "../contexts/ThemeContext";
import { getThesisFileUrl } from "../lib/api";
import { RADIUS, SPACE } from "../lib/tokens";

export interface ThesisRepositoryItem {
  id: string | number;
  title?: string;
  abstract?: string;
  content?: string;
  category?: string;
  repository_category?: string;
  pdf_url?: string;
  department?: string;
  attachments?: { mime_type?: string; storage_key?: string; url?: string }[];
  uploader?: { full_name?: string; department_name?: string };
  author?: { full_name?: string };
}

export default function ThesisRepositoryCard({ item }: { item: ThesisRepositoryItem }) {
  const { colors } = useTheme();
  const category = item.category || item.repository_category;
  const isGraduate = category === "Graduate Dissertation";
  const abstractText = item.abstract || item.content || "No abstract provided for this manuscript.";

  const handleOpenPdf = async () => {
    const pdfAttachment = item.attachments?.find(
      (a) => a.mime_type === "application/pdf" || a.storage_key?.endsWith(".pdf")
    );
    const directUrl = pdfAttachment?.url;
    if (!directUrl && !item.pdf_url && !pdfAttachment?.storage_key) {
      Alert.alert("Manuscript unavailable", "This repository item does not have an attached PDF.");
      return;
    }
    try {
      const url = directUrl || (await getThesisFileUrl(String(item.id)));
      await Linking.openURL(url);
    } catch (err: any) {
      Alert.alert("Could not open manuscript", err.message || "The file is not available.");
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[styles.author, { color: colors.textTertiary }]} numberOfLines={1}>
            {item.uploader?.full_name || item.author?.full_name || "Academic Author"} •{" "}
            {item.uploader?.department_name || item.department || "Academic Department"}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: isGraduate ? colors.badgeImageBg : colors.badgeWebsiteBg },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: isGraduate ? colors.badgeImageText : colors.badgeWebsiteText },
            ]}
          >
            {isGraduate ? "GRADUATE" : "UNDERGRAD"}
          </Text>
        </View>
      </View>

      <Text style={[styles.abstract, { color: colors.textSecondary }]} numberOfLines={3}>
        {abstractText}
      </Text>

      <TouchableOpacity
        onPress={handleOpenPdf}
        style={[styles.readBtn, { backgroundColor: colors.actionSurface }]}
        accessibilityRole="button"
        accessibilityLabel={`Read manuscript ${item.title || ""}`}
      >
        <BookOpen size={15} color={colors.action} style={{ marginRight: 6 }} />
        <Text style={[styles.readBtnText, { color: colors.action }]}>Read Manuscript</Text>
        <ExternalLink size={13} color={colors.action} style={{ marginLeft: 4 }} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACE.x4,
    marginBottom: SPACE.x3,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: SPACE.x2,
  },
  titleBlock: {
    flex: 1,
    paddingRight: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
    marginBottom: 4,
  },
  author: {
    fontSize: 12.5,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  abstract: {
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: SPACE.x3,
  },
  readBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  readBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
