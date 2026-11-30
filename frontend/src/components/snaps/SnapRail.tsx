import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Plus } from "lucide-react-native";
import { AppImage } from "../AppImage";
import Avatar from "../Avatar";
import { resolveFileUrl } from "../../lib/files";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { RADIUS, SPACE } from "../../lib/tokens";
import type { SnapGroup } from "../../lib/snaps";

interface SnapRailProps {
  groups: SnapGroup[];
  loading?: boolean;
  onAddSnap: () => void;
  onOpenGroup: (group: SnapGroup) => void;
}

export default function SnapRail({
  groups,
  loading = false,
  onAddSnap,
  onOpenGroup,
}: SnapRailProps) {
  const { user, profile } = useAuth();
  const { colors } = useTheme();

  const currentUserId = user?.id;

  // Separate current user's snaps group from peers
  const selfGroup = groups.find((g) => g.author_id === currentUserId);
  const peerGroups = groups.filter((g) => g.author_id !== currentUserId);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Your snap, or a card to add one */}
        {selfGroup && selfGroup.snaps.length > 0 ? (
          // Self with active snaps
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.border,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => onOpenGroup(selfGroup)}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="View your snaps"
              style={StyleSheet.absoluteFill}
            >
              <AppImage
                source={resolveFileUrl(selfGroup.snaps[selfGroup.snaps.length - 1]?.media_key)}
                style={styles.cardBg}
                contentFit="cover"
              />
              <View style={styles.gradientOverlay} />
              <View style={styles.avatarBadge}>
                <Avatar
                  name={profile?.full_name || profile?.username || "You"}
                  avatarUrl={profile?.avatar_url}
                  size={36}
                />
              </View>
              <Text style={styles.cardAuthorName} numberOfLines={1}>
                Your snap
              </Text>
            </TouchableOpacity>

            {/* Sibling add button, not nested inside another button */}
            <TouchableOpacity
              onPress={onAddSnap}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Add a Quick Snap"
              style={[
                styles.addFloatingBtn,
                { backgroundColor: colors.brandSolid },
              ]}
            >
              <Plus size={16} color="#FFFFFF" strokeWidth={3} />
            </TouchableOpacity>
          </View>
        ) : (
          // No active snap yet: a card that starts one
          <TouchableOpacity
            onPress={onAddSnap}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Add a Quick Snap"
            style={[
              styles.card,
              {
                backgroundColor: colors.surfaceSunken,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.createSnapWrap}>
              <View style={styles.createSnapTop}>
                <Avatar
                  name={profile?.full_name || profile?.username || "You"}
                  avatarUrl={profile?.avatar_url}
                  size={58}
                />
              </View>
              <View style={[styles.createSnapBottom, { backgroundColor: colors.surface }]}>
                <View style={[styles.createSnapPlus, { backgroundColor: colors.brandSolid }]}>
                  <Plus size={18} color="#FFFFFF" strokeWidth={3} />
                </View>
                <Text style={[styles.createSnapLabel, { color: colors.ink }]}>
                  Add a snap
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Peers' snaps */}
        {loading && peerGroups.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.brand} />
          </View>
        ) : (
          peerGroups.map((group) => {
            const latestSnap = group.snaps[group.snaps.length - 1];
            const mediaUrl = resolveFileUrl(latestSnap?.media_key);

            return (
              <TouchableOpacity
                key={group.author_id}
                onPress={() => onOpenGroup(group)}
                activeOpacity={0.88}
                accessibilityRole="button"
                accessibilityLabel={`${group.full_name || group.username}'s snaps`}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surfaceSunken,
                    borderColor: group.has_unviewed ? colors.brandSolid : colors.border,
                  },
                ]}
              >
                {mediaUrl ? (
                  <AppImage
                    source={mediaUrl}
                    style={styles.cardBg}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.cardBg, { backgroundColor: colors.surfaceSunken }]} />
                )}

                <View style={styles.gradientOverlay} />

                {/* Avatar with unviewed ring */}
                <View
                  style={[
                    styles.avatarBadge,
                    {
                      borderColor: group.has_unviewed ? colors.brandSolid : colors.border,
                      borderWidth: group.has_unviewed ? 2.5 : 1,
                    },
                  ]}
                >
                  <Avatar
                    name={group.full_name || group.username}
                    avatarUrl={group.avatar_url}
                    size={34}
                  />
                </View>

                {/* Author Name */}
                <Text style={styles.cardAuthorName} numberOfLines={2}>
                  {group.full_name || group.username}
                </Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: SPACE.x3,
    marginBottom: SPACE.x3,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACE.x3,
    gap: SPACE.x2,
    alignItems: "center",
  },
  card: {
    width: 110,
    height: 172,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
  },
  cardBg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  gradientOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  avatarBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    borderRadius: 20,
    padding: 2,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  addFloatingBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  cardAuthorName: {
    position: "absolute",
    bottom: 8,
    left: 8,
    right: 8,
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
    textShadowColor: "rgba(0, 0, 0, 0.75)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  createSnapWrap: {
    flex: 1,
  },
  createSnapTop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  createSnapBottom: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  createSnapPlus: {
    position: "absolute",
    top: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    elevation: 4,
  },
  createSnapLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    marginTop: 14,
    textAlign: "center",
  },
  loadingWrap: {
    width: 80,
    height: 172,
    alignItems: "center",
    justifyContent: "center",
  },
});
