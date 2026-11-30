import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { KeyRound, ShieldCheck } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import {
  elevateSessionWithMfa,
  enrollMfa,
  listMfaFactors,
  verifyMfaEnrollment,
  type MfaEnrollResult,
} from "../../lib/auth";
import { setAdminAppPreview } from "../../lib/panelMode";
import { RADIUS, SPACE } from "../../lib/tokens";
import { CONSOLE_TEXT } from "./consoleTheme";

/**
 * Inline MFA gate for the Admin Console.
 * Shown when an admin/superadmin enters `/(admin)` with an AAL1 session
 * (for example, after Google OAuth or before MFA enrollment completes),
 * elevating the session to AAL2 without kicking them back to login.
 */
export default function AdminMfaGate() {
  const router = useRouter();
  const { colors } = useTheme();
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [needsEnrollment, setNeedsEnrollment] = useState(false);
  const [enrollData, setEnrollData] = useState<MfaEnrollResult | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const factors = await listMfaFactors();
        const hasVerified = Array.isArray(factors)
          ? factors.some((f) => f.type === "totp" && f.status === "verified")
          : false;
        if (!hasVerified) {
          const enrolled = await enrollMfa();
          if (active) {
            setNeedsEnrollment(true);
            setEnrollData(enrolled);
          }
        } else if (active) {
          setNeedsEnrollment(false);
        }
      } catch (e: any) {
        if (active) {
          setError(e?.message || "Could not check MFA status. Please try again.");
        }
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async () => {
    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      if (needsEnrollment) {
        if (!enrollData?.factor_id) {
          throw new Error("Missing MFA enrollment factor.");
        }
        await verifyMfaEnrollment(enrollData.factor_id, trimmed);
      } else {
        await elevateSessionWithMfa(trimmed);
      }
    } catch (e: any) {
      setError(e?.message || "Invalid verification code. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: colors.surfacePage }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: SPACE.x6,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            width: "100%",
            maxWidth: 440,
            borderRadius: RADIUS.lg,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            padding: SPACE.x6,
            gap: SPACE.x4,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: RADIUS.md,
              backgroundColor: colors.brandWash,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ShieldCheck size={24} color={colors.brand} strokeWidth={1.9} />
          </View>

          <View style={{ gap: SPACE.x1 }}>
            <Text style={{ ...CONSOLE_TEXT.pageTitle, fontSize: 22, lineHeight: 28, color: colors.ink }}>
              {needsEnrollment ? "Set up admin MFA" : "Verify admin session"}
            </Text>
            <Text style={{ ...CONSOLE_TEXT.body, color: colors.inkSoft }}>
              {needsEnrollment
                ? "Admin and superadmin accounts require an authenticator app before opening the console."
                : "Enter the 6-digit code from your authenticator app to unlock the admin console."}
            </Text>
          </View>

          {checking ? (
            <View style={{ paddingVertical: SPACE.x6, alignItems: "center", gap: SPACE.x3 }}>
              <ActivityIndicator size="large" color={colors.brandSolid} />
              <Text style={{ ...CONSOLE_TEXT.body, color: colors.inkSoft }}>Checking MFA status…</Text>
            </View>
          ) : (
            <>
              {needsEnrollment && enrollData ? (
                <View
                  style={{
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: colors.line,
                    backgroundColor: colors.panelInset,
                    padding: SPACE.x4,
                    alignItems: "center",
                    gap: SPACE.x3,
                  }}
                >
                  {enrollData.qr_code_url ? (
                    <Image
                      source={{ uri: enrollData.qr_code_url }}
                      style={{ width: 168, height: 168, borderRadius: RADIUS.sm, backgroundColor: "#FFFFFF" }}
                      resizeMode="contain"
                    />
                  ) : null}
                  {enrollData.secret ? (
                    <View style={{ alignItems: "center", gap: 4 }}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: colors.inkSoft, textTransform: "uppercase" }}>
                        Manual setup key
                      </Text>
                      <Text
                        selectable
                        style={{
                          fontSize: 13,
                          fontWeight: "700",
                          color: colors.ink,
                          letterSpacing: 1,
                        }}
                      >
                        {enrollData.secret}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={{ gap: SPACE.x2 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.inkSoft, textTransform: "uppercase" }}>
                  6-digit authenticator code
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: SPACE.x2,
                    borderRadius: RADIUS.sm,
                    borderWidth: 1,
                    borderColor: error ? colors.coral : colors.line,
                    backgroundColor: colors.panelInset,
                    paddingHorizontal: SPACE.x3,
                    height: 46,
                  }}
                >
                  <KeyRound size={16} color={colors.inkSoft} />
                  <TextInput
                    value={code}
                    onChangeText={(text) => {
                      setError("");
                      setCode(text.replace(/[^0-9]/g, "").slice(0, 6));
                    }}
                    placeholder="000000"
                    placeholderTextColor={colors.inkSoft}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus
                    onSubmitEditing={handleSubmit}
                    style={{
                      flex: 1,
                      fontSize: 18,
                      fontWeight: "700",
                      letterSpacing: 4,
                      color: colors.ink,
                    }}
                  />
                </View>
              </View>

              {error ? (
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.coralText }}>
                  {error}
                </Text>
              ) : null}

              <View style={{ flexDirection: "row", gap: SPACE.x3, marginTop: SPACE.x1 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setAdminAppPreview(true);
                    router.replace("/(tabs)/");
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 42,
                    borderRadius: RADIUS.sm,
                    borderWidth: 1,
                    borderColor: colors.line,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Text style={{ ...CONSOLE_TEXT.strong, fontSize: 13, color: colors.inkSoft }}>
                    Back to app
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={submitting}
                  onPress={handleSubmit}
                  style={({ pressed }) => ({
                    flex: 2,
                    minHeight: 42,
                    borderRadius: RADIUS.sm,
                    backgroundColor: colors.brandSolid,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: submitting ? 0.6 : pressed ? 0.88 : 1,
                  })}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={colors.textOnBrandSolid} />
                  ) : (
                    <Text style={{ ...CONSOLE_TEXT.strong, fontSize: 13, color: colors.textOnBrandSolid }}>
                      {needsEnrollment ? "Enable MFA & unlock" : "Verify & unlock"}
                    </Text>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
