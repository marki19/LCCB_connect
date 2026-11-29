import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RefreshCw, WifiOff } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { useNetworkStatus } from "../../lib/network";
import { SPACE, TYPE } from "../../lib/tokens";
import Button from "./Button";

type OfflineScreenProps = {
  checking?: boolean;
  onRetry: () => void;
};

export function OfflineScreen({ checking = false, onRetry }: OfflineScreenProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfacePage }}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: SPACE.x6,
        }}
      >
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.destructiveSurface,
            marginBottom: SPACE.x5,
          }}
        >
          <WifiOff size={32} color={colors.destructiveText} strokeWidth={1.9} />
        </View>

        <Text
          style={{
            ...TYPE.h2,
            color: colors.textPrimary,
            textAlign: "center",
          }}
        >
          No internet connection
        </Text>

        <Text
          style={{
            ...TYPE.body,
            color: colors.textSecondary,
            textAlign: "center",
            maxWidth: 320,
            marginTop: SPACE.x2,
            lineHeight: 22,
          }}
        >
          LCCB Connect needs an active Wi-Fi or mobile data connection to load your campus feed and messages.
        </Text>

        <View style={{ marginTop: SPACE.x6, alignItems: "center" }}>
          <Button
            label={checking ? "Checking connection..." : "Try again"}
            icon={RefreshCw}
            variant="primary"
            size="lg"
            loading={checking}
            onPress={onRetry}
            style={{ minWidth: 180 }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

/**
 * Shows a full-screen offline error view when the device has no internet
 * reachability on launch or resume, keeping children mounted once back online.
 */
export function OfflineGate({ children }: { children: ReactNode }) {
  const { isOffline, checking, retry } = useNetworkStatus();

  if (isOffline) {
    return <OfflineScreen checking={checking} onRetry={() => void retry()} />;
  }

  return <>{children}</>;
}
