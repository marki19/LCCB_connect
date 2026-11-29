import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { ChevronLeft, ChevronRight, ChevronsLeft } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { RADIUS, SPACE, TYPE } from "../../lib/tokens";

type PaginationBarProps = {
  page: number;
  pageSize: number;
  itemCount: number;
  total: number;
  totalPages?: number;
  hasPrev: boolean;
  hasNext: boolean;
  loading?: boolean;
  onFirst?: () => void;
  onPrev: () => void;
  onNext: () => void;
};

function NavButton({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }: any) =>
        ({
          opacity: disabled ? 0.38 : pressed ? 0.75 : 1,
          cursor: disabled ? "auto" : "pointer",
        }) as any
      }
    >
      <View
        style={{
          minWidth: 36,
          height: 36,
          paddingHorizontal: SPACE.x2,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceSunken,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
        }}
      >
        {children}
      </View>
    </Pressable>
  );
}

export default function PaginationBar({
  page,
  pageSize,
  itemCount,
  total,
  totalPages,
  hasPrev,
  hasNext,
  loading = false,
  onFirst,
  onPrev,
  onNext,
}: PaginationBarProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 520;

  if (itemCount === 0 && !hasPrev && !hasNext) {
    return null;
  }

  const start = itemCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = (page - 1) * pageSize + itemCount;
  const summaryText =
    total > 0
      ? `Showing ${start}–${Math.min(end, total)} of ${total}`
      : `Showing ${start}–${end}`;

  return (
    <View
      style={{
        marginTop: SPACE.x4,
        paddingHorizontal: SPACE.x4,
        paddingVertical: SPACE.x3,
        borderRadius: RADIUS.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        flexDirection: compact ? "column" : "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE.x3,
      }}
    >
      <Text style={{ ...TYPE.caption, color: colors.inkSoft, fontWeight: "600" }}>
        {summaryText}
      </Text>

      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.x2 }}>
        {onFirst ? (
          <NavButton label="First page" disabled={loading || !hasPrev} onPress={onFirst}>
            <ChevronsLeft size={16} color={colors.ink} />
          </NavButton>
        ) : null}

        <NavButton label="Previous page" disabled={loading || !hasPrev} onPress={onPrev}>
          <ChevronLeft size={16} color={colors.ink} />
          {!compact ? (
            <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.ink }}>Prev</Text>
          ) : null}
        </NavButton>

        <View
          style={{
            paddingHorizontal: SPACE.x3,
            height: 36,
            borderRadius: RADIUS.md,
            backgroundColor: colors.brandWash,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.brand }}>
            {totalPages && total > 0 ? `Page ${page} of ${totalPages}` : `Page ${page}`}
          </Text>
        </View>

        <NavButton label="Next page" disabled={loading || !hasNext} onPress={onNext}>
          {!compact ? (
            <Text style={{ ...TYPE.caption, fontWeight: "700", color: colors.ink }}>Next</Text>
          ) : null}
          <ChevronRight size={16} color={colors.ink} />
        </NavButton>
      </View>
    </View>
  );
}
