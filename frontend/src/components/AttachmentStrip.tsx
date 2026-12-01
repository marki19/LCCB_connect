import React, { useState } from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useTheme } from "../contexts/ThemeContext";
import FilePreviewModal, { FilePreviewItem } from "./files/FilePreviewModal";
import InlineDocumentViewer from "./files/InlineDocumentViewer";
import { getDocSlideId, isPreviewableAttachment } from "./WebPreviewCarousel";
import type { PostAttachment } from "../types";

type Props = {
  attachments?: PostAttachment[] | null;
  postId?: string | number;
  authorId?: string;
  authorName?: string;
  authorAvatarUrl?: string;
  isOwner?: boolean;
  mode?: "card" | "expanded";
  excludePreviewable?: boolean;
};

export default function AttachmentStrip({
  attachments,
  postId,
  authorId,
  authorName,
  authorAvatarUrl,
  isOwner = false,
  mode = "card",
  excludePreviewable = false,
}: Props) {
  const { colors } = useTheme();
  const router = useRouter();
  const [previewDoc, setPreviewDoc] = useState<FilePreviewItem | null>(null);

  if (!attachments || attachments.length === 0) return null;

  // Filter for document attachments (non-image files)
  const docs = attachments.filter(
    (att) =>
      att.mime_type &&
      !att.mime_type.startsWith("image/") &&
      (!excludePreviewable || !isPreviewableAttachment(att))
  );

  if (docs.length === 0) return null;

  return (
    <View style={[styles.container, mode === "expanded" && { flex: 1, marginHorizontal: 0, marginBottom: 0 }]}>
      {mode !== "expanded" && (
        <Text style={[styles.header, { color: colors.textTertiary }]}>
          {`Attachments (${docs.length})`}
        </Text>
      )}
      <View style={[styles.list, mode === "expanded" && { flex: 1 }]}>
        {docs.map((doc, idx) => (
          <InlineDocumentViewer
            key={doc.id || doc.storage_key || idx}
            attachment={doc}
            postId={postId}
            authorId={authorId}
            authorName={authorName}
            authorAvatarUrl={authorAvatarUrl}
            isOwner={isOwner}
            mode={mode}
            onOpenFullscreen={() => {
              if (postId) {
                router.push({
                  pathname: "/post/[id]",
                  params: { id: String(postId), slide: getDocSlideId(doc, idx) },
                });
                return;
              }
              setPreviewDoc({
                url: doc.url,
                storage_key: doc.storage_key,
                file_name: doc.file_name,
                mime_type: doc.mime_type,
                size_bytes: doc.size_bytes,
                preview_keys: doc.preview_keys,
                page_count: doc.page_count,
              });
            }}
          />
        ))}
      </View>

      <View
        onStartShouldSetResponder={() => true}
        {...(Platform.OS === "web" ? ({ onClick: (e: any) => e.stopPropagation() } as any) : {})}
      >
        <FilePreviewModal
          visible={Boolean(previewDoc)}
          file={previewDoc}
          postId={postId}
          authorId={authorId}
          authorName={authorName}
          authorAvatarUrl={authorAvatarUrl}
          isOwner={isOwner}
          onClose={() => setPreviewDoc(null)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 14,
    marginBottom: 12,
  },
  header: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  list: {
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  info: {
    flex: 1,
    marginRight: 6,
  },
  fileName: {
    fontSize: 13,
    fontWeight: "600",
  },
  size: {
    fontSize: 11,
    marginTop: 1,
  },
  openIcon: {
    marginLeft: 4,
  },
  previewIconWrap: {
    marginLeft: 4,
    padding: 2,
  },
});
