import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Check, ChevronDown, X } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { elevation, RADIUS, SPACE } from "../../lib/tokens";
import Modal from "./Modal";

export type FilterDropdownOption = {
  value: string;
  label: string;
};

type AnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type FilterDropdownProps = {
  value: string | null;
  options: FilterDropdownOption[];
  onChange: (value: string | null) => void;
  allLabel?: string;
  renderIcon?: (color: string) => ReactNode;
  accessibilityLabel?: string;
};

/**
 * Compact pill-style filter dropdown.
 *
 * Renders an inline filter pill that opens an anchored dropdown menu on
 * tablet/desktop viewports and a bottom sheet modal on mobile viewports.
 */
export default function FilterDropdown({
  value,
  options,
  onChange,
  allLabel = "All",
  renderIcon,
  accessibilityLabel,
}: FilterDropdownProps) {
  const { colors } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<ComponentRef<typeof View>>(null);

  const isMobile = windowWidth < 640;
  const selectedOption = options.find((opt) => opt.value === value) ?? null;
  const displayLabel = selectedOption ? selectedOption.label : allLabel;
  const isActive = value !== null;
  const iconColor = isActive ? "#FFFFFF" : colors.textSecondary;

  useEffect(() => {
    if (Platform.OS !== "web" || !open) return;
    const win: any = (globalThis as any).window;
    const onKeyDown = (event: any) => {
      if (event.key === "Escape") setOpen(false);
    };
    win?.addEventListener?.("keydown", onKeyDown);
    return () => {
      win?.removeEventListener?.("keydown", onKeyDown);
    };
  }, [open]);

  const handleOpen = () => {
    if (!isMobile && triggerRef.current?.measureInWindow) {
      triggerRef.current.measureInWindow((x: number, y: number, width: number, height: number) => {
        if (width > 0 && height > 0) {
          setAnchor({ x, y, width, height });
        } else {
          setAnchor(null);
        }
        setOpen(true);
      });
      return;
    }
    setAnchor(null);
    setOpen(true);
  };

  const handleSelect = (nextValue: string | null) => {
    onChange(nextValue);
    setOpen(false);
  };

  const renderOptionsList = () => {
    const allItems: Array<{ value: string | null; label: string }> = [
      { value: null, label: allLabel },
      ...options,
    ];

    return allItems.map((item, idx) => {
      const isSelected = item.value === value;
      const isLast = idx === allItems.length - 1;
      return (
        <TouchableOpacity
          key={item.value ?? "__all__"}
          accessibilityRole="menuitem"
          accessibilityLabel={item.label}
          accessibilityState={{ selected: isSelected }}
          activeOpacity={0.75}
          onPress={() => handleSelect(item.value)}
          style={[
            styles.optionRow,
            {
              backgroundColor: isSelected ? colors.primarySurface : "transparent",
              borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
              borderBottomColor: colors.divider,
            },
          ]}
        >
          <Text
            style={{
              flex: 1,
              fontSize: 13.5,
              color: isSelected ? colors.primary : colors.textPrimary,
              fontWeight: isSelected ? "700" : "500",
              marginRight: SPACE.x2,
            }}
            numberOfLines={2}
          >
            {item.label}
          </Text>
          {isSelected ? <Check size={16} color={colors.primary} strokeWidth={2.4} /> : null}
        </TouchableOpacity>
      );
    });
  };

  const dropdownWidth = anchor ? Math.min(Math.max(anchor.width, 230), 320) : 260;
  const dropdownLeft = anchor
    ? Math.max(12, Math.min(anchor.x, windowWidth - dropdownWidth - 12))
    : 16;
  const dropdownTop = anchor ? anchor.y + anchor.height + 6 : 120;
  const dropdownMaxHeight = Math.max(160, Math.min(340, windowHeight - dropdownTop - 20));

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <TouchableOpacity
          onPress={handleOpen}
          activeOpacity={0.8}
          style={[
            styles.pill,
            {
              backgroundColor: isActive ? colors.brandSolid : colors.surfaceSunken,
              borderColor: isActive ? colors.brandSolid : colors.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? displayLabel}
          accessibilityState={{ expanded: open }}
        >
          {renderIcon ? <View style={styles.leadingIcon}>{renderIcon(iconColor)}</View> : null}
          <Text
            style={[
              styles.pillText,
              { color: isActive ? "#FFFFFF" : colors.textPrimary },
            ]}
            numberOfLines={1}
          >
            {displayLabel}
          </Text>
          <ChevronDown
            size={14}
            color={isActive ? "#FFFFFF" : colors.textSecondary}
            style={{ marginLeft: 5 }}
          />
        </TouchableOpacity>
      </View>

      {isMobile || !anchor ? (
        <Modal
          visible={open}
          onClose={() => setOpen(false)}
          maxWidth={400}
          accessibilityLabel={accessibilityLabel ?? allLabel}
          sheetOnMobile
        >
          <View style={{ flexShrink: 1 }}>
            <View
              style={[
                styles.sheetHeader,
                { borderBottomColor: colors.divider },
              ]}
            >
              <Text style={{ fontSize: 16, fontWeight: "700", color: colors.textPrimary }}>
                {allLabel}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setOpen(false)}
                hitSlop={8}
                style={({ pressed }) => ({ padding: SPACE.x1, opacity: pressed ? 0.6 : 1 })}
              >
                <X size={20} color={colors.textTertiary} />
              </Pressable>
            </View>
            <ScrollView
              style={{ flexGrow: 0, flexShrink: 1 }}
              contentContainerStyle={{ paddingBottom: SPACE.x3 }}
            >
              {renderOptionsList()}
            </ScrollView>
          </View>
        </Modal>
      ) : (
        <RNModal
          visible={open}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setOpen(false)}
        >
          <View style={{ flex: 1 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close dropdown"
              onPress={() => setOpen(false)}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                styles.popoverMenu,
                {
                  top: dropdownTop,
                  left: dropdownLeft,
                  width: dropdownWidth,
                  maxHeight: dropdownMaxHeight,
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  ...elevation("lg", colors),
                },
              ]}
            >
              <ScrollView bounces={false} showsVerticalScrollIndicator>
                {renderOptionsList()}
              </ScrollView>
            </View>
          </View>
        </RNModal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  leadingIcon: {
    marginRight: 5,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACE.x5,
    paddingVertical: SPACE.x4,
    borderBottomWidth: 1,
  },
  popoverMenu: {
    position: "absolute",
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: "hidden",
    paddingVertical: SPACE.x1,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACE.x4,
    paddingVertical: SPACE.x3,
    minHeight: 44,
  },
});
