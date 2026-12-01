import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from "react-native";
import { X, Check, Ban, ShieldCheck, Clock, Eye } from "lucide-react-native";
import Avatar from "../Avatar";
import { useTheme } from "../../contexts/ThemeContext";
import { useToast } from "../../contexts/ToastContext";
import {
  listIncomingDocumentRequests,
  decideDocumentRequest,
  revokeDocumentGrant,
  type DocumentAccessRequest,
} from "../../lib/documentAccess";
import { RADIUS, SPACE } from "../../lib/tokens";

interface DocumentAccessManagerModalProps {
  visible: boolean;
  postId: string | number;
  onClose: () => void;
}

export default function DocumentAccessManagerModal({
  visible,
  postId,
  onClose,
}: DocumentAccessManagerModalProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<DocumentAccessRequest[]>([]);
  const [grants, setGrants] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [daysInput, setDaysInput] = useState("7");
  const [opensInput, setOpensInput] = useState("3");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listIncomingDocumentRequests(postId);
      setRequests(data.requests || []);
      setGrants(data.grants || []);
    } catch (err: any) {
      showToast({ message: err?.message || "Failed to load access requests", tone: "error" });
    } finally {
      setLoading(false);
    }
  }, [postId, showToast]);

  useEffect(() => {
    if (visible) void load();
  }, [visible, load]);

  const handleDecision = async (reqId: string, decision: "approved" | "declined") => {
    setBusyId(reqId);
    try {
      await decideDocumentRequest(reqId, decision, {
        expires_in_days: Math.max(1, Math.min(365, parseInt(daysInput, 10) || 7)),
        max_opens: Math.max(1, Math.min(100, parseInt(opensInput, 10) || 3)),
      });
      showToast({
        message: decision === "approved" ? "Access granted." : "Request declined.",
        tone: decision === "approved" ? "success" : "info",
      });
      await load();
    } catch (err: any) {
      showToast({ message: err?.message || "Action failed", tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (grantId: string) => {
    setBusyId(grantId);
    try {
      await revokeDocumentGrant(grantId);
      showToast({ message: "Access revoked.", tone: "info" });
      await load();
    } catch (err: any) {
      showToast({ message: err?.message || "Failed to revoke grant", tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const pending = requests.filter((r) => r.status === "pending");

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            Platform.OS === "web" ? { maxWidth: 540, width: "100%" } : undefined,
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <ShieldCheck size={18} color={colors.brand} />
              <Text style={[styles.title, { color: colors.textPrimary }]}>Manage Document Access</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.surfaceSunken }]}>
              <X size={16} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Default grant limits */}
          <View style={[styles.limitsBar, { backgroundColor: colors.surfaceSunken, borderBottomColor: colors.divider }]}>
            <Text style={[styles.limitsLabel, { color: colors.textSecondary }]}>Grant limits:</Text>
            <View style={styles.limitInputWrap}>
              <Clock size={13} color={colors.textTertiary} />
              <TextInput
                value={daysInput}
                onChangeText={(t) => setDaysInput(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
                maxLength={3}
                style={[styles.limitInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface }]}
              />
              <Text style={[styles.limitUnit, { color: colors.textTertiary }]}>days</Text>
            </View>
            <View style={styles.limitInputWrap}>
              <Eye size={13} color={colors.textTertiary} />
              <TextInput
                value={opensInput}
                onChangeText={(t) => setOpensInput(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
                maxLength={3}
                style={[styles.limitInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface }]}
              />
              <Text style={[styles.limitUnit, { color: colors.textTertiary }]}>opens</Text>
            </View>
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.brand} />
            </View>
          ) : (
            <ScrollView style={styles.scrollBody} contentContainerStyle={{ padding: SPACE.x4, gap: SPACE.x4 }}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                  Pending Requests ({pending.length})
                </Text>
                {pending.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textTertiary }]}>No pending requests.</Text>
                ) : (
                  pending.map((req) => (
                    <View
                      key={req.id}
                      style={[styles.rowCard, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
                    >
                      <View style={styles.rowTop}>
                        <Avatar
                          name={req.requester?.full_name || req.requester?.username}
                          avatarUrl={req.requester?.avatar_url}
                          size={34}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.personName, { color: colors.textPrimary }]}>
                            {req.requester?.full_name || req.requester?.username}
                          </Text>
                          <Text style={[styles.personMeta, { color: colors.textTertiary }]}>
                            {req.requester?.department_name || "LCCB"} · {new Date(req.submitted_at).toLocaleDateString()}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.reasonText, { color: colors.textSecondary }]}>{req.reason}</Text>
                      <View style={styles.btnRow}>
                        <TouchableOpacity
                          onPress={() => handleDecision(req.id, "declined")}
                          disabled={busyId === req.id}
                          style={[styles.actionBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
                        >
                          <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>Decline</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDecision(req.id, "approved")}
                          disabled={busyId === req.id}
                          style={[styles.actionBtn, { backgroundColor: colors.brandSolid, borderColor: colors.brandSolid }]}
                        >
                          <Check size={14} color="#FFFFFF" />
                          <Text style={[styles.actionBtnText, { color: "#FFFFFF" }]}>Approve</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </View>

              <View>
                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                  Active Grants ({grants.length})
                </Text>
                {grants.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textTertiary }]}>No active grants.</Text>
                ) : (
                  grants.map((g) => (
                    <View
                      key={g.id}
                      style={[styles.rowCard, { backgroundColor: colors.surfaceSunken, borderColor: colors.border }]}
                    >
                      <View style={styles.rowTop}>
                        <Avatar
                          name={g.grantee?.full_name || g.grantee?.username}
                          avatarUrl={g.grantee?.avatar_url}
                          size={34}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.personName, { color: colors.textPrimary }]}>
                            {g.grantee?.full_name || g.grantee?.username}
                          </Text>
                          <Text style={[styles.personMeta, { color: colors.textTertiary }]}>
                            {g.opens_used}/{g.max_opens} opens · Expires {new Date(g.expires_at).toLocaleDateString()}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => handleRevoke(g.id)}
                          disabled={busyId === g.id}
                          style={[styles.revokeBtn, { borderColor: colors.destructive + "50", backgroundColor: colors.destructiveSurface }]}
                        >
                          <Ban size={13} color={colors.destructive} />
                          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.destructive }}>Revoke</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACE.x4,
  },
  card: {
    width: "100%",
    maxHeight: "86%",
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: SPACE.x4,
    borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontWeight: "700" },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  limitsBar: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: SPACE.x4,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  limitsLabel: { fontSize: 12, fontWeight: "600" },
  limitInputWrap: { flexDirection: "row", alignItems: "center", gap: 5 },
  limitInput: {
    width: 44,
    height: 28,
    borderWidth: 1,
    borderRadius: 6,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    paddingVertical: 0,
  },
  limitUnit: { fontSize: 12 },
  centerBox: { paddingVertical: 48, alignItems: "center" },
  scrollBody: { maxHeight: 460 },
  sectionTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", marginBottom: 8 },
  emptyText: { fontSize: 13 },
  rowCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACE.x3,
    gap: 8,
    marginBottom: 8,
  },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  personName: { fontSize: 14, fontWeight: "700" },
  personMeta: { fontSize: 11.5 },
  reasonText: { fontSize: 13, lineHeight: 18 },
  btnRow: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 12, fontWeight: "700" },
  revokeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
});
