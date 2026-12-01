import { View } from "react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { elevation, RADIUS, SPACE } from "../../lib/tokens";
import { Skeleton } from "./Skeleton";

/**
 * Card-shaped feed skeleton used by Home, Projects/Capstones, and Discussions.
 */
export function FeedSkeletonList({
  count = 3,
  horizontalPadding = SPACE.x4,
}: {
  count?: number;
  horizontalPadding?: number;
}) {
  const { colors } = useTheme();

  return (
    <View style={{ paddingHorizontal: horizontalPadding, paddingTop: SPACE.x2, gap: SPACE.x3 }}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={{
            borderRadius: RADIUS.xl,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.panel,
            padding: SPACE.x4,
            gap: SPACE.x3,
            ...elevation("sm", colors),
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x3 }}>
            <Skeleton width={38} height={38} radius={19} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton width="45%" height={11} radius={5} />
              <Skeleton width="28%" height={9} radius={5} />
            </View>
          </View>
          <Skeleton width="90%" height={13} radius={6} />
          <Skeleton width="68%" height={11} radius={6} />
          {index === 0 ? <Skeleton width="100%" height={150} radius={RADIUS.lg} /> : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Compact row skeleton used by Chats, Friends, Search, and Find Friends.
 */
export function ListRowSkeleton({
  count = 6,
  horizontalPadding = SPACE.x4,
}: {
  count?: number;
  horizontalPadding?: number;
}) {
  const { colors } = useTheme();

  return (
    <View style={{ paddingHorizontal: horizontalPadding, paddingTop: SPACE.x2, gap: SPACE.x3 }}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: SPACE.x3,
            paddingVertical: SPACE.x2,
            paddingHorizontal: SPACE.x3,
            borderRadius: RADIUS.lg,
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.line,
          }}
        >
          <Skeleton width={44} height={44} radius={22} />
          <View style={{ flex: 1, gap: 7 }}>
            <Skeleton width={index % 2 === 0 ? "52%" : "64%"} height={12} radius={6} />
            <Skeleton width={index % 2 === 0 ? "76%" : "44%"} height={10} radius={5} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Full-screen profile skeleton (cover banner + avatar + bio + feed cards).
 */
export function ProfileSkeleton() {
  const { colors } = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfacePage }}>
      <View style={{ flex: 1, width: "100%", maxWidth: 960, alignSelf: "center" }}>
        <Skeleton width="100%" height={180} radius={0} />
        <View style={{ paddingHorizontal: SPACE.x4, marginTop: -40, gap: SPACE.x3 }}>
          <Skeleton width={92} height={92} radius={46} />
          <Skeleton width="42%" height={20} radius={6} />
          <Skeleton width="28%" height={12} radius={6} />
          <Skeleton width="78%" height={12} radius={6} />
        </View>
        <View style={{ marginTop: SPACE.x5 }}>
          <FeedSkeletonList count={2} />
        </View>
      </View>
    </View>
  );
}

/**
 * Alternating left/right bubble skeleton for chat threads.
 */
export function ThreadSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={{ flex: 1, paddingHorizontal: SPACE.x4, paddingVertical: SPACE.x4, gap: SPACE.x3, justifyContent: "flex-end" }}>
      {Array.from({ length: count }).map((_, index) => {
        const isMine = index % 2 === 1;
        return (
          <View
            key={index}
            style={{
              alignSelf: isMine ? "flex-end" : "flex-start",
              width: isMine ? "62%" : "70%",
            }}
          >
            <Skeleton
              width="100%"
              height={index % 3 === 0 ? 54 : 38}
              radius={RADIUS.lg}
            />
          </View>
        );
      })}
    </View>
  );
}
