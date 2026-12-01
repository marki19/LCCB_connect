import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Image,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ArrowLeft,
  Send,
  Check,
  CheckCheck,
  Clock,
  ShieldAlert,
  MoreVertical,
  Flag,
  Ban,
  ShieldCheck,
  X,
  Image as ImageIcon,
  MessageCircle,
} from "lucide-react-native";
import Avatar, { PRESENCE_LABELS } from "../Avatar";
import { useAuth } from "../../contexts/AuthContext";
import { usePresence } from "../../contexts/PresenceContext";
import { useTheme } from "../../contexts/ThemeContext";
import Modal from "../ui/Modal";
import { ThreadSkeleton } from "../ui/SkeletonLoaders";
import NoteBubble from "../profile/NoteBubble";
import ChatImageBubble from "../chat/ChatImageBubble";
import ChatImageLightbox from "../chat/ChatImageLightbox";
import { AppImage } from "../AppImage";
import { pickImage } from "../../lib/upload";
import {
  formatMediaMessage,
  parseMessageContent,
  uploadChatImage,
} from "../../lib/chatMedia";
import { useConversationRealtime, type PendingMessage } from "../../hooks/useConversationRealtime";
import {
  acceptConversation,
  blockUser,
  getConversation,
  listBlocked,
  listConversations,
  listRequests,
  reportMessage,
  unblockUser,
} from "../../lib/messages";
import { ApiError } from "../../lib/api";
import { setActiveConversation } from "../../lib/push";
import { messageStatus, type Conversation, type Message } from "../../types";
import { focusRing, RADIUS, SPACE, TYPE } from "../../lib/tokens";
import Button, { IconButton } from "../ui/Button";
import Card from "../ui/Card";

/**
 * 1:1 thread (Messaging_plan.md §6, §7, §9, §12): bubbles + sent/delivered/seen
 * ticks + typing + the "requested" banner/Accept + offline pending bubbles +
 * trust & safety (report a message, block/unblock the peer).
 *
 * Owns no page chrome: the host route wraps it in a `SafeAreaView` (phone) or
 * drops it into the right pane of the desktop split view. `onBack` is only
 * passed by the full-page presentation.
 */

type ThreadPaneProps = {
  conversationId: string | null;
  onBack?: () => void;
};


const REPORT_REASONS = ["Spam", "Harassment", "Inappropriate content", "Scam or fraud"];

const formatMessageTime = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (isToday) return timeStr;
  const isThisYear = d.getFullYear() === now.getFullYear();
  const dateStr = d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(isThisYear ? {} : { year: "numeric" }),
  });
  return `${dateStr}, ${timeStr}`;
};

function Ticks({ message }: { message: Message }) {
  const { colors } = useTheme();
  const status = messageStatus(message);
  if (status === "seen") return <CheckCheck size={12} color={colors.brand} />;
  if (status === "delivered") return <CheckCheck size={12} color={colors.inkFaint} />;
  return <Check size={12} color={colors.inkFaint} />;
}

function ThreadMessageRow({
  message,
  mine,
  peerName,
  colors,
  onLongPress,
  onPressImage,
}: {
  message: Message;
  mine: boolean;
  peerName: string;
  colors: any;
  onLongPress?: () => void;
  onPressImage?: (url: string, caption?: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [clicked, setClicked] = useState(false);
  const isExposed = hovered || clicked;
  const parsed = parseMessageContent(message.body);

  const toggleClicked = () => {
    setClicked((prev) => !prev);
  };

  return (
    <View
      style={{
        marginBottom: SPACE.x2,
        paddingHorizontal: SPACE.x3,
        alignItems: mine ? "flex-end" : "flex-start",
      }}
    >
      <Pressable
        onPress={toggleClicked}
        onLongPress={onLongPress}
        delayLongPress={350}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityLabel={`${mine ? "You" : peerName}: ${parsed.isMedia ? "photo" : message.body}`}
        accessibilityHint="Tap to show or hide sent time"
        style={({ pressed }: any) => [
          {
            maxWidth: "78%",
            width: parsed.isMedia ? 280 : undefined,
            cursor: "pointer",
            opacity: pressed ? 0.88 : (hovered || clicked) ? 0.96 : 1,
          },
        ]}
      >
        {parsed.isMedia && parsed.mediaUrl ? (
          <ChatImageBubble
            mediaUrl={parsed.mediaUrl}
            caption={parsed.text}
            isMine={mine}
            maxWidth={280}
            onPressImage={onPressImage}
          />
        ) : (
          <View
            style={{
              backgroundColor: mine ? colors.bubbleMine : colors.bubblePeer,
              borderRadius: RADIUS.lg,
              borderBottomRightRadius: mine ? 4 : RADIUS.lg,
              borderBottomLeftRadius: mine ? RADIUS.lg : 4,
              paddingHorizontal: SPACE.x3,
              paddingVertical: SPACE.x2,
              borderWidth: mine ? 0 : 1,
              borderColor: mine ? "transparent" : colors.border,
            }}
          >
            <Text
              style={{
                fontSize: 15,
                lineHeight: 20,
                color: mine ? colors.bubbleMineText : colors.bubblePeerText,
              }}
            >
              {message.body}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Exposed time sent on hover or after click */}
      {isExposed && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            marginTop: 3,
            paddingHorizontal: 4,
            alignSelf: mine ? "flex-end" : "flex-start",
          }}
        >
          <Text
            style={{
              fontSize: 11,
              color: colors.inkFaint,
              fontWeight: "500",
            }}
          >
            {mine
              ? `Sent ${formatMessageTime(message.created_at)}`
              : formatMessageTime(message.created_at)}
          </Text>
          {mine && <Ticks message={message} />}
        </View>
      )}
    </View>
  );
}

export default function ThreadPane({ conversationId, onBack }: ThreadPaneProps) {
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;
  const { modeOf } = usePresence();
  const { colors } = useTheme();

  const { messages, pending, loading, peerTyping, send, sendMedia, notifyTyping, loadOlder } =
    useConversationRealtime(conversationId);

  // Foreground push suppression (§10): while this thread is focused, don't show
  // a banner for messages arriving in it.
  useFocusEffect(
    useCallback(() => {
      setActiveConversation(conversationId);
      return () => setActiveConversation(null);
    }, [conversationId])
  );

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<Message | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [composerFocused, setComposerFocused] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{ uri: string } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [lightboxData, setLightboxData] = useState<{ url: string; caption?: string } | null>(null);
  const listRef = useRef<FlatList<Message>>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handlePickImage = async () => {
    if (!canReply || uploadingImage || sending) return;
    try {
      const res = await pickImage({ allowsEditing: false });
      if (res && res.uri) {
        setAttachedImage({ uri: res.uri });
      }
    } catch (err) {
      console.error("Failed to pick image in ThreadPane:", err);
    }
  };

  // Resolve the thread + peer (works for deep links, not just inbox taps).
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    (async () => {
      try {
        const direct = await getConversation(conversationId);
        if (!cancelled && direct) {
          setConversation(direct);
          return;
        }
      } catch {
        // Fall back to listing if direct lookup fails
      }
      try {
        const [chats, requests] = await Promise.all([listConversations(), listRequests()]);
        const found = [...chats, ...requests.received, ...requests.sent].find(
          (c) => c.id === conversationId
        );
        if (!cancelled && found) setConversation(found);
      } catch {
        // Header falls back to a generic label.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const peer = conversation?.peer ?? null;
  const peerName = peer?.full_name || peer?.username || "Conversation";
  const peerMode = peer ? modeOf(peer.id) : null;

  // Has the caller blocked this peer? The server enforces it regardless; this
  // only drives the banner and the disabled composer.
  useEffect(() => {
    const peerId = conversation?.peer?.id;
    if (!peerId) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await listBlocked();
        if (!cancelled) setBlocked(rows.some((b) => b.blocked_id === peerId));
      } catch {
        // Leave the default; a send would still be refused server-side.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversation?.peer?.id]);

  const isRequester = conversation?.requester_id === userId;
  const isRequested = conversation?.status === "requested";
  // Pre-accept, only the requester may send; a block stops everyone.
  const canReply = !blocked && (!isRequested || isRequester);

  const formatLastSeen = (iso?: string | null): string | null => {
    if (!iso) return null;
    const ts = new Date(iso).getTime();
    if (!Number.isFinite(ts)) return null;
    const mins = Math.max(1, Math.floor((Date.now() - ts) / 60_000));
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  const lastSeenText = !peerMode ? formatLastSeen(peer?.last_seen_at) : null;

  const subtitle = peerTyping
    ? "typing…"
    : peerMode
    ? PRESENCE_LABELS[peerMode]
    : lastSeenText
    ? `Active ${lastSeenText}`
    : "Offline";

  const displayMessages = useMemo(() => messages, [messages]);

  const handleDraftChange = (text: string) => {
    setDraft(text);
    if (!conversationId) return;
    if (text.trim()) notifyTyping(true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => notifyTyping(false), 2000);
  };

  const handleSend = async () => {
    const text = draft.trim();
    if ((!text && !attachedImage) || sending || uploadingImage || !canReply) return;
    setSending(true);
    notifyTyping(false);

    if (attachedImage) {
      const imgUri = attachedImage.uri;
      setDraft("");
      setAttachedImage(null);
      try {
        await sendMedia(imgUri, text);
      } catch (err) {
        setNotice({
          title: "Upload failed",
          message: err instanceof Error ? err.message : "Could not upload image.",
        });
      } finally {
        setSending(false);
      }
      return;
    }

    setDraft("");

    try {
      await send(text);
    } catch (err) {
      // A 4xx (blocked / validation) is permanent — surface it. A network/5xx
      // failure was queued in the outbox and shows as a pending bubble instead.
      const status = err instanceof ApiError ? err.status : 0;
      if (status >= 400 && status < 500) {
        setNotice({
          title: "Message not sent",
          message: err instanceof Error ? err.message : "Please try again.",
        });
      }
    } finally {
      setSending(false);
    }
  };

  const latestReportable = useMemo(() => {
    // Prefer the peer's most recent message (what "report this conversation"
    // usually means), else the last message in the thread.
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].sender_id !== userId) return messages[i];
    }
    return messages.length ? messages[messages.length - 1] : null;
  }, [messages, userId]);

  const handleBlock = async () => {
    if (!peer) return;
    setActionBusy(true);
    try {
      await blockUser(peer.id);
      setBlocked(true);
      setConfirmBlockOpen(false);
      setSafetyOpen(false);
    } catch (err) {
      setConfirmBlockOpen(false);
      setNotice({
        title: "Could not block",
        message: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const confirmBlock = () => {
    if (!peer) return;
    setSafetyOpen(false);
    setConfirmBlockOpen(true);
  };

  const handleUnblock = async () => {
    if (!peer) return;
    setActionBusy(true);
    try {
      await unblockUser(peer.id);
      setBlocked(false);
      setSafetyOpen(false);
    } catch (err) {
      setNotice({
        title: "Could not unblock",
        message: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const openReport = (message: Message | null) => {
    if (!message) return;
    setReportTarget(message);
    setReportReason("");
    setSafetyOpen(false);
    setReportOpen(true);
  };

  const submitReport = async () => {
    if (!reportTarget) return;
    setActionBusy(true);
    try {
      await reportMessage(reportTarget.id, reportReason.trim() || undefined);
      setReportOpen(false);
      setReportTarget(null);
      setNotice({
        title: "Report submitted",
        message: "Thank you — a moderator will review this message.",
      });
    } catch (err) {
      setNotice({
        title: "Could not report",
        message: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleAccept = async () => {
    if (!conversation) return;
    setAccepting(true);
    try {
      await acceptConversation(conversation.id);
      setConversation({ ...conversation, status: "active" });
    } catch {
      // Leave the banner so the user can retry.
    } finally {
      setAccepting(false);
    }
  };

  const renderBubble = (message: Message) => {
    const mine = message.sender_id === userId;
    return (
      <ThreadMessageRow
        key={message.id}
        message={message}
        mine={mine}
        peerName={peerName}
        colors={colors}
        onLongPress={() => openReport(message)}
        onPressImage={(url, cap) => setLightboxData({ url, caption: cap })}
      />
    );
  };

  const renderPending = (item: PendingMessage) => {
    const parsedPending = parseMessageContent(item.body);
    if (parsedPending.isMedia && parsedPending.mediaUrl) {
      return (
        <View
          key={item.clientMsgId}
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            marginBottom: SPACE.x2,
            paddingHorizontal: SPACE.x3,
          }}
        >
          <ChatImageBubble
            mediaUrl={parsedPending.mediaUrl}
            caption={parsedPending.text}
            isMine={true}
            sending={true}
            maxWidth={280}
            statusFooter={
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  marginTop: 3,
                  gap: 4,
                }}
              >
                <Clock size={11} color={colors.brand} />
                <Text style={{ fontSize: 10, color: colors.brand }}>Sending…</Text>
              </View>
            }
          />
        </View>
      );
    }

    return (
      <View
        key={item.clientMsgId}
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          marginBottom: SPACE.x2,
          paddingHorizontal: SPACE.x3,
        }}
      >
        <View
          style={{
            maxWidth: "78%",
            backgroundColor: colors.primarySurfaceAlt,
            borderRadius: RADIUS.lg,
            borderBottomRightRadius: 4,
            paddingHorizontal: SPACE.x3,
            paddingVertical: SPACE.x2,
          }}
        >
          <Text style={{ fontSize: 15, lineHeight: 20, color: colors.brand }}>{item.body}</Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              marginTop: 3,
              gap: 4,
            }}
          >
            <Clock size={11} color={colors.brand} />
            <Text style={{ fontSize: 10, color: colors.brand }}>Sending…</Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfacePage }}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: SPACE.x3,
          paddingHorizontal: SPACE.x4,
          minHeight: 64,
          backgroundColor: colors.panel,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        }}
      >
        {onBack ? (
          <IconButton icon={ArrowLeft} label="Back to inbox" onPress={onBack} />
        ) : null}
        <Pressable
          onPress={() => {
            if (peer?.id) {
              router.push(`/profile/${peer.id}`);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={`View ${peerName}'s profile`}
          style={({ pressed, hovered }: any) => [
            {
              flexDirection: "row",
              alignItems: "center",
              gap: SPACE.x3,
              flex: 1,
              minWidth: 0,
              cursor: (peer?.id ? "pointer" : "auto") as any,
              opacity: pressed ? 0.8 : hovered ? 0.92 : 1,
            },
          ]}
        >
          <View style={{ position: "relative", alignItems: "center" }}>
            {peer?.note ? (
              <View style={{ position: "absolute", top: -20, zIndex: 10 }}>
                <NoteBubble note={peer.note} variant="compact" />
              </View>
            ) : null}
            <Avatar
              name={peerName}
              avatarUrl={peer?.avatar_url}
              size={40}
              showPresence
              mode={peerMode}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={{ ...TYPE.title, color: colors.ink, fontWeight: "700" }}
            >
              {peerName}
            </Text>
            {peer?.note && !peerTyping ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <MessageCircle size={12} color={colors.brand} />
                <Text
                  numberOfLines={1}
                  style={{
                    ...TYPE.caption,
                    color: colors.brand,
                    fontWeight: "600",
                    flexShrink: 1,
                  }}
                >
                  &quot;{peer.note}&quot;
                </Text>
              </View>
            ) : (
              <Text
                numberOfLines={1}
                style={{
                  ...TYPE.caption,
                  color: peerTyping ? colors.brand : colors.inkFaint,
                  fontWeight: peerTyping ? "600" : "400",
                }}
              >
                {subtitle}
              </Text>
            )}
          </View>
        </Pressable>
        <View style={{ position: "relative", zIndex: 100 }}>
          <IconButton
            icon={MoreVertical}
            label="Conversation safety options"
            onPress={() => setSafetyOpen((v) => !v)}
          />

          {safetyOpen && (
            <>
              {/* Outside-click trap */}
              <Pressable
                onPress={() => setSafetyOpen(false)}
                style={[
                  StyleSheet.absoluteFill,
                  Platform.OS === "web"
                    ? ({ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 } as any)
                    : { zIndex: 1000 },
                ]}
                accessibilityLabel="Close options"
              />

              {/* Popover anchored right under the three-dots */}
              <View
                style={{
                  position: "absolute",
                  top: 42,
                  right: 0,
                  width: 220,
                  backgroundColor: colors.surface,
                  borderRadius: RADIUS.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingVertical: SPACE.x1,
                  zIndex: 1001,
                  shadowColor: colors.shadow,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.15,
                  shadowRadius: 12,
                  elevation: 8,
                }}
              >
                <Text
                  style={{
                    ...TYPE.micro,
                    color: colors.inkFaint,
                    paddingHorizontal: SPACE.x3,
                    paddingTop: SPACE.x2,
                    paddingBottom: SPACE.x1,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                  }}
                >
                  Safety
                </Text>

                <Pressable
                  onPress={() => openReport(latestReportable)}
                  disabled={!latestReportable}
                  accessibilityRole="button"
                  accessibilityLabel="Report message"
                  style={({ pressed, hovered }: any) => [
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      gap: SPACE.x3,
                      paddingHorizontal: SPACE.x3,
                      paddingVertical: 10,
                      backgroundColor: pressed || hovered ? colors.hoverOverlay : "transparent",
                      opacity: latestReportable ? 1 : 0.5,
                      cursor: (latestReportable ? "pointer" : "default") as any,
                    },
                  ]}
                >
                  <Flag size={16} color={colors.accentText} />
                  <Text style={{ ...TYPE.bodyStrong, fontSize: 13.5, color: colors.ink }}>
                    Report message
                  </Text>
                </Pressable>

                {blocked ? (
                  <Pressable
                    onPress={() => void handleUnblock()}
                    disabled={actionBusy}
                    accessibilityRole="button"
                    accessibilityLabel={`Unblock ${peerName}`}
                    style={({ pressed, hovered }: any) => [
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: SPACE.x3,
                        paddingHorizontal: SPACE.x3,
                        paddingVertical: 10,
                        backgroundColor: pressed || hovered ? colors.hoverOverlay : "transparent",
                        cursor: "pointer" as any,
                      },
                    ]}
                  >
                    <ShieldCheck size={16} color={colors.jadeText} />
                    <Text style={{ ...TYPE.bodyStrong, fontSize: 13.5, color: colors.ink }}>
                      Unblock {peerName}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={confirmBlock}
                    disabled={actionBusy || !peer}
                    accessibilityRole="button"
                    accessibilityLabel={`Block ${peerName}`}
                    style={({ pressed, hovered }: any) => [
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: SPACE.x3,
                        paddingHorizontal: SPACE.x3,
                        paddingVertical: 10,
                        backgroundColor: pressed || hovered ? colors.hoverOverlay : "transparent",
                        cursor: "pointer" as any,
                      },
                    ]}
                  >
                    <Ban size={16} color={colors.destructive} />
                    <Text
                      style={{
                        ...TYPE.bodyStrong,
                        fontSize: 13.5,
                        color: colors.destructiveText,
                      }}
                    >
                      Block {peerName}
                    </Text>
                  </Pressable>
                )}
              </View>
            </>
          )}
        </View>
      </View>

      {/* Blocked banner */}
      {blocked && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: SPACE.x2,
            backgroundColor: colors.coralWash,
            borderBottomWidth: 1,
            borderBottomColor: colors.coral,
            paddingHorizontal: SPACE.x4,
            paddingVertical: SPACE.x3,
          }}
        >
          <Ban size={18} color={colors.coralText} />
          <Text
            style={{
              flex: 1,
              ...TYPE.caption,
              color: colors.coralText,
              lineHeight: 17,
            }}
          >
            You blocked {peerName}. Unblock to continue messaging.
          </Text>
          <Button
            label="Unblock"
            variant="danger"
            size="sm"
            onPress={() => void handleUnblock()}
            loading={actionBusy}
            disabled={actionBusy}
          />
        </View>
      )}

      {/* Requested banner */}
      {isRequested && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: SPACE.x2,
            backgroundColor: colors.accentWash,
            borderBottomWidth: 1,
            borderBottomColor: colors.accent,
            paddingHorizontal: SPACE.x4,
            paddingVertical: SPACE.x3,
          }}
        >
          <ShieldAlert size={18} color={colors.accentText} />
          <Text
            style={{
              flex: 1,
              ...TYPE.caption,
              color: colors.accentText,
              lineHeight: 17,
            }}
          >
            {isRequester
              ? "Request sent. You can keep messaging — they'll see it under Requests."
              : "This is a message request. Accept to reply."}
          </Text>
          {!isRequester && (
            <Button
              label="Accept"
              size="sm"
              onPress={() => void handleAccept()}
              loading={accepting}
              disabled={accepting}
            />
          )}
        </View>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        {loading ? (
          <ThreadSkeleton count={6} />
        ) : (
          <FlatList
            ref={listRef}
            style={{ flex: 1 }}
            data={displayMessages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingVertical: SPACE.x3 }}
            renderItem={({ item }) => renderBubble(item)}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListHeaderComponent={
              messages.length >= 50 ? (
                <View style={{ alignItems: "center", paddingVertical: SPACE.x2 }}>
                  <Button
                    label="Load earlier messages"
                    variant="ghost"
                    size="sm"
                    onPress={() => void loadOlder()}
                  />
                </View>
              ) : undefined
            }
            ListFooterComponent={
              <>
                {pending.map((p) => (
                  <View key={p.clientMsgId}>{renderPending(p)}</View>
                ))}
              </>
            }
            ListEmptyComponent={
              <View style={{ alignItems: "center", paddingTop: SPACE.x10, paddingHorizontal: SPACE.x8 }}>
                <Card style={{ alignItems: "center", padding: SPACE.x6, maxWidth: 360 }}>
                  <Text
                    style={{
                      ...TYPE.caption,
                      color: colors.inkSoft,
                      textAlign: "center",
                      lineHeight: 20,
                    }}
                  >
                    No messages yet. Say hello to {peerName}.
                  </Text>
                </Card>
              </View>
            }
          />
        )}

        {/* Image Attachment Preview */}
        {attachedImage && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: SPACE.x3,
              paddingTop: SPACE.x2,
              paddingBottom: SPACE.x1,
              backgroundColor: colors.panel,
              borderTopWidth: 1,
              borderTopColor: colors.line,
            }}
          >
            <View style={{ position: "relative" }}>
              <AppImage
                source={{ uri: attachedImage.uri }}
                style={{ width: 56, height: 56, borderRadius: RADIUS.md }}
                contentFit="cover"
              />
              <Pressable
                onPress={() => setAttachedImage(null)}
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                style={{
                  position: "absolute",
                  top: -6,
                  right: -6,
                  backgroundColor: colors.surfaceOverlay,
                  borderRadius: 10,
                  width: 20,
                  height: 20,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={12} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        )}

        {/* Composer */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: SPACE.x2,
            paddingHorizontal: SPACE.x3,
            paddingVertical: SPACE.x3,
            backgroundColor: colors.panel,
            borderTopWidth: attachedImage ? 0 : 1,
            borderTopColor: colors.line,
          }}
        >
          {canReply && (
            <Pressable
              onPress={handlePickImage}
              disabled={uploadingImage || sending}
              accessibilityRole="button"
              accessibilityLabel="Attach photo"
              style={({ pressed, hovered }: any) => [
                {
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: hovered ? colors.surfaceSunken : "transparent",
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <ImageIcon size={20} color={colors.inkSoft} />
            </Pressable>
          )}

          <TextInput
            value={draft}
            onChangeText={handleDraftChange}
            editable={canReply}
            placeholder={
              canReply
                ? attachedImage
                  ? "Add a caption…"
                  : "Message…"
                : blocked
                ? "You blocked this user"
                : "Accept the request to reply"
            }
            placeholderTextColor={colors.textTertiary}
            multiline
            onFocus={() => setComposerFocused(true)}
            onBlur={() => setComposerFocused(false)}
            accessibilityLabel="Message"
            style={[
              {
                flex: 1,
                maxHeight: 120,
                backgroundColor: colors.inputBg,
                borderRadius: RADIUS.lg,
                borderWidth: 1,
                borderColor: composerFocused ? colors.inputBorderFocus : colors.inputBorder,
                paddingHorizontal: SPACE.x3,
                paddingVertical: SPACE.x2,
                fontSize: 15,
                lineHeight: 20,
                color: colors.ink,
                opacity: canReply ? 1 : 0.6,
                outlineStyle: "none",
              } as any,
              focusRing(colors, composerFocused),
            ]}
          />
          <Pressable
            onPress={() => void handleSend()}
            disabled={(!draft.trim() && !attachedImage) || !canReply || sending || uploadingImage}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: (!draft.trim() && !attachedImage) || !canReply || sending || uploadingImage }}
            onFocus={() => {}}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor:
                (draft.trim() || attachedImage) && canReply ? colors.brandSolid : colors.surfaceSunken,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            {sending || uploadingImage ? (
              <ActivityIndicator accessibilityLabel="Loading" size="small" color={colors.textOnBrandSolid} />
            ) : (
              <Send
                size={18}
                color={(draft.trim() || attachedImage) && canReply ? colors.textOnBrandSolid : colors.inkFaint}
              />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>


      {/* Report reason */}
      <Modal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        maxWidth={520}
        accessibilityLabel="Report message"
      >
        <View style={{ padding: SPACE.x5 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: SPACE.x1,
            }}
          >
            <Text style={{ ...TYPE.h2, color: colors.ink }}>Report message</Text>
            <IconButton icon={X} label="Close" size={36} onPress={() => setReportOpen(false)} />
          </View>
          <Text style={{ ...TYPE.caption, color: colors.inkFaint, marginBottom: SPACE.x3 }}>
            Tell a moderator why. The other person isn&apos;t told who reported them.
          </Text>

          {reportTarget && (
            <View
              style={{
                backgroundColor: colors.surfaceSunken,
                borderRadius: RADIUS.md,
                padding: SPACE.x3,
                marginBottom: SPACE.x4,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <Text
                numberOfLines={3}
                style={{ ...TYPE.caption, color: colors.inkSoft, fontStyle: "italic" }}
              >
                {reportTarget.body}
              </Text>
            </View>
          )}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.x2, marginBottom: SPACE.x4 }}>
            {REPORT_REASONS.map((reason) => {
              const active = reportReason === reason;
              return (
                <Pressable
                  key={reason}
                  onPress={() => setReportReason(active ? "" : reason)}
                  accessibilityRole="button"
                  accessibilityLabel={reason}
                  accessibilityState={{ selected: active }}
                  onFocus={() => {}}
                  style={({ pressed }) => ({
                    paddingHorizontal: SPACE.x3,
                    minHeight: 36,
                    justifyContent: "center",
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: active ? colors.brand : colors.line,
                    backgroundColor: active
                      ? colors.brandSolid
                      : pressed
                      ? colors.surfaceSunken
                      : colors.panel,
                  })}
                >
                  <Text
                    style={{
                      ...TYPE.caption,
                      fontWeight: "600",
                      color: active ? colors.textOnBrandSolid : colors.inkSoft,
                    }}
                  >
                    {reason}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={reportReason}
            onChangeText={setReportReason}
            placeholder="Add details (optional)"
            placeholderTextColor={colors.textTertiary}
            multiline
            accessibilityLabel="Report details"
            style={{
              backgroundColor: colors.inputBg,
              borderRadius: RADIUS.md,
              borderWidth: 1,
              borderColor: colors.inputBorder,
              paddingHorizontal: SPACE.x3,
              paddingVertical: SPACE.x2,
              fontSize: 14,
              color: colors.ink,
              minHeight: 72,
              textAlignVertical: "top",
              outlineStyle: "none",
            } as any}
          />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "flex-end",
              gap: SPACE.x3,
              marginTop: SPACE.x4,
            }}
          >
            <Button label="Cancel" variant="secondary" onPress={() => setReportOpen(false)} />
            <Button
              label="Submit report"
              onPress={() => void submitReport()}
              loading={actionBusy}
              disabled={actionBusy}
            />
          </View>
        </View>
      </Modal>

      {/* Block confirmation */}
      <Modal
        visible={confirmBlockOpen}
        onClose={() => {
          if (!actionBusy) setConfirmBlockOpen(false);
        }}
        maxWidth={440}
        accessibilityLabel="Block user confirmation"
      >
        <View style={{ padding: SPACE.x6 }}>
          <Text style={{ ...TYPE.h2, color: colors.ink }}>Block user?</Text>
          <Text style={{ ...TYPE.body, color: colors.inkSoft, marginTop: SPACE.x2 }}>
            Block {peerName}? Neither of you will be able to message the other.
          </Text>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "flex-end",
              gap: SPACE.x3,
              marginTop: SPACE.x5,
            }}
          >
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setConfirmBlockOpen(false)}
              disabled={actionBusy}
            />
            <Button
              label="Block"
              variant="danger"
              onPress={() => void handleBlock()}
              loading={actionBusy}
            />
          </View>
        </View>
      </Modal>

      {/* Notice */}
      <Modal
        visible={!!notice}
        onClose={() => setNotice(null)}
        maxWidth={440}
        accessibilityLabel={notice?.title ?? "Notice"}
      >
        <View style={{ padding: SPACE.x6 }}>
          <Text style={{ ...TYPE.h2, color: colors.ink }}>{notice?.title}</Text>
          <Text style={{ ...TYPE.body, color: colors.inkSoft, marginTop: SPACE.x2 }}>
            {notice?.message}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: SPACE.x5 }}>
            <Button label="Got it" onPress={() => setNotice(null)} />
          </View>
        </View>
      </Modal>

      <ChatImageLightbox
        visible={Boolean(lightboxData?.url)}
        imageUrl={lightboxData?.url || null}
        caption={lightboxData?.caption}
        onClose={() => setLightboxData(null)}
      />
    </View>
  );
}
