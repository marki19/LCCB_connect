import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Globe, Users, UserCheck, Lock, Trash2, X, Check } from "lucide-react-native";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import Avatar from "../Avatar";
import { useTheme } from "../../contexts/ThemeContext";
import { useToast } from "../../contexts/ToastContext";
import { useAuth } from "../../contexts/AuthContext";
import { updateNote, deleteNote } from "../../lib/api";
import { listFriends } from "../../lib/messages";
import { RADIUS, SPACE } from "../../lib/tokens";

type FriendItem = Awaited<ReturnType<typeof listFriends>>[number];

export type NoteVisibility = "public" | "friends" | "custom" | "private";

interface NoteComposerProps {
  visible: boolean;
  initialNote?: string | null;
  initialVisibility?: NoteVisibility | null;
  initialAudience?: string[];
  onClose: () => void;
  onSaved: (newNote: string | null, visibility: NoteVisibility, audience: string[]) => void;
}

const VISIBILITY_OPTIONS: {
  value: NoteVisibility;
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string }>;
}[] = [
  { value: "friends", label: "Friends", Icon: Users },
  { value: "public", label: "Public", Icon: Globe },
  { value: "custom", label: "Custom", Icon: UserCheck },
  { value: "private", label: "Only me", Icon: Lock },
];

export default function NoteComposer({
  visible,
  initialNote,
  initialVisibility,
  initialAudience,
  onClose,
  onSaved,
}: NoteComposerProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { refreshProfile } = useAuth();

  const [noteInput, setNoteInput] = useState(initialNote || "");
  const [visibility, setVisibility] = useState<NoteVisibility>(initialVisibility || "friends");
  const [audience, setAudience] = useState<string[]>(initialAudience || []);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [saving, setSaving] = useState(false);

  const hasNote = Boolean(initialNote && initialNote.trim().length > 0);

  useEffect(() => {
    if (!visible) return;
    setNoteInput(initialNote || "");
    setVisibility(initialVisibility || "friends");
    setAudience(initialAudience || []);
  }, [visible, initialNote, initialVisibility, initialAudience]);

  useEffect(() => {
    if (!visible || visibility !== "custom" || friends.length > 0) return;
    let cancelled = false;
    setLoadingFriends(true);
    listFriends(100)
      .then((list) => {
        if (!cancelled) setFriends(Array.isArray(list) ? list : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingFriends(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, visibility, friends.length]);

  const handleClose = useCallback(() => {
    if (!saving) onClose();
  }, [saving, onClose]);

  const toggleFriend = (id: string) => {
    setAudience((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    const clean = noteInput.trim();
    if (!clean && !hasNote) return;
    if (clean && visibility === "custom" && audience.length === 0) {
      showToast({ message: "Select at least one friend for Custom visibility.", tone: "info" });
      return;
    }
    setSaving(true);
    try {
      if (clean.length === 0) {
        await deleteNote();
        onSaved(null, visibility, audience);
        showToast({ message: "Note removed", tone: "info" });
      } else {
        await updateNote(clean, visibility, visibility === "custom" ? audience : undefined);
        onSaved(clean, visibility, visibility === "custom" ? audience : []);
        showToast({ message: "Note shared!", tone: "success" });
      }
      void refreshProfile();
      onClose();
    } catch (err: any) {
      showToast({ message: err?.message || "Failed to update note", tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await deleteNote();
      onSaved(null, visibility, audience);
      showToast({ message: "Note deleted", tone: "info" });
      void refreshProfile();
      onClose();
    } catch (err: any) {
      showToast({ message: err?.message || "Failed to delete note", tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} onClose={handleClose} maxWidth={440} sheetOnMobile={false}>
      <View style={styles.modalCard}>
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: colors.ink }]}>
            {hasNote ? "Edit Note" : "Share a Thought"}
          </Text>
          <Pressable
            onPress={handleClose}
            disabled={saving}
            style={({ pressed, hovered }: any) => [
              styles.closeBtn,
              {
                backgroundColor: colors.surfaceSunken,
                opacity: pressed ? 0.7 : hovered ? 0.9 : 1,
              },
            ]}
          >
            <X size={16} color={colors.ink} />
          </Pressable>
        </View>

        <Text style={[styles.modalSubtitle, { color: colors.inkSoft }]}>
          Notes appear above your avatar on your profile and in Messages.
        </Text>

        <View
          style={[
            styles.inputContainer,
            { borderColor: colors.border, backgroundColor: colors.surfaceSunken },
          ]}
        >
          <TextInput
            value={noteInput}
            onChangeText={setNoteInput}
            placeholder="Share a thought..."
            placeholderTextColor={colors.inkFaint}
            maxLength={60}
            autoFocus
            returnKeyType="send"
            onSubmitEditing={handleSave}
            style={[
              styles.textInput,
              {
                color: colors.ink,
                outlineStyle: "none" as any,
              },
            ]}
          />
          <Text style={[styles.charCount, { color: colors.inkFaint }]}>
            {noteInput.length}/60
          </Text>
        </View>

        {/* Audience Picker */}
        <Text style={[styles.sectionLabel, { color: colors.inkSoft }]}>Who can see this</Text>
        <View style={styles.visRow}>
          {VISIBILITY_OPTIONS.map(({ value, label, Icon }) => {
            const active = visibility === value;
            return (
              <Pressable
                key={value}
                onPress={() => setVisibility(value)}
                disabled={saving}
                style={[
                  styles.visChip,
                  {
                    backgroundColor: active ? colors.brandSolid : colors.surfaceSunken,
                    borderColor: active ? colors.brandSolid : colors.border,
                  },
                ]}
              >
                <Icon size={13} color={active ? "#FFFFFF" : colors.inkSoft} />
                <Text
                  style={[
                    styles.visChipText,
                    { color: active ? "#FFFFFF" : colors.inkSoft },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Custom friend selector */}
        {visibility === "custom" ? (
          <View
            style={[
              styles.customListWrap,
              { borderColor: colors.border, backgroundColor: colors.surfaceSunken },
            ]}
          >
            {loadingFriends ? (
              <View style={styles.customCenter}>
                <ActivityIndicator size="small" color={colors.brand} />
              </View>
            ) : friends.length === 0 ? (
              <Text style={[styles.customEmpty, { color: colors.inkFaint }]}>
                No accepted friends yet.
              </Text>
            ) : (
              <ScrollView style={styles.customScroll} nestedScrollEnabled>
                {friends.map((friend) => {
                  const peer = friend.peer;
                  if (!peer) return null;
                  const selected = audience.includes(peer.id);
                  return (
                    <Pressable
                      key={peer.id}
                      onPress={() => toggleFriend(peer.id)}
                      style={styles.friendRow}
                    >
                      <Avatar
                        name={peer.full_name || peer.username}
                        avatarUrl={peer.avatar_url}
                        size={28}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.friendName, { color: colors.ink }]}
                      >
                        {peer.full_name || peer.username}
                      </Text>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: selected ? colors.brandSolid : colors.border,
                            backgroundColor: selected ? colors.brandSolid : "transparent",
                          },
                        ]}
                      >
                        {selected ? <Check size={12} color="#FFFFFF" /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        ) : null}

        <View style={styles.modalActions}>
          {hasNote && (
            <Pressable
              onPress={handleDelete}
              disabled={saving}
              style={({ pressed, hovered }: any) => [
                styles.deleteBtn,
                {
                  borderColor: colors.destructive + "40",
                  backgroundColor: colors.destructive + "12",
                  opacity: pressed ? 0.7 : hovered ? 0.9 : 1,
                },
              ]}
            >
              <Trash2 size={15} color={colors.destructive} />
              <Text style={[styles.deleteBtnText, { color: colors.destructive }]}>Clear</Text>
            </Pressable>
          )}

          <View style={{ flex: 1 }} />

          <Button label="Cancel" variant="ghost" onPress={handleClose} disabled={saving} />
          <Button
            label={saving ? "Saving..." : "Share"}
            variant="primary"
            loading={saving}
            onPress={handleSave}
            disabled={saving || (!hasNote && noteInput.trim().length === 0)}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalCard: {
    padding: SPACE.x5,
    width: "100%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: SPACE.x4,
  },
  inputContainer: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACE.x3,
    paddingVertical: SPACE.x2,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACE.x3,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 6,
  },
  charCount: {
    fontSize: 12,
    marginLeft: 8,
    fontWeight: "600",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 8,
  },
  visRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: SPACE.x3,
  },
  visChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  visChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  customListWrap: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    maxHeight: 150,
    marginBottom: SPACE.x3,
    padding: SPACE.x2,
  },
  customCenter: {
    paddingVertical: 16,
    alignItems: "center",
  },
  customEmpty: {
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 12,
  },
  customScroll: {
    maxHeight: 134,
  },
  friendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  friendName: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  modalActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.x2,
    marginTop: SPACE.x2,
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  deleteBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
