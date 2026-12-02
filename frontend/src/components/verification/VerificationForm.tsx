import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, TextInput, useWindowDimensions, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AlertCircle, Shield, Clock, CheckCircle2 } from "lucide-react-native";
import { useTheme } from "../../contexts/ThemeContext";
import { fetchDepartments, fetchCourses, fetchAcademicLevels } from "../../lib/catalog";
import { buildFieldDefs, validateAll } from "../../lib/verification";
import { RADIUS, SPACE, TYPE } from "../../lib/tokens";
import type { Department, Course } from "../../types";
import type { SelectableRole, VerificationRole } from "../../lib/verification";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Modal from "../ui/Modal";
import Reveal from "../ui/Reveal";
import SelectField, { SelectOption } from "../SelectField";
import TextField from "../ui/TextField";
import DatePickerField from "../ui/DatePickerField";

type Props = {
  /** The role the form renders for — the chosen role, or the profile's own. */
  role: VerificationRole;
  /** Field shape from GET /verification/mine (the authoritative `fields` object). */
  fields: { department: boolean; course: boolean; yearLevel: boolean } | null;
  /** Whether the caller's email ends with @lccbonline.edu.ph. */
  schoolAccount: boolean;
  /** Prefilled values from the latest request or profile. */
  initialValues: Partial<{
    full_name: string;
    student_id: string;
    department_id: string;
    course_id: string;
    year_level: string;
    birthdate: string;
  }>;
  /** Whether full_name is locked (already set on profile from a previous attempt). */
  fullNameLocked: boolean;
  /** Current request status — controls button label and editability. */
  requestStatus: "unverified" | "pending" | "approved" | "declined" | null;
  /** Reviewer note when declined. */
  declineNote?: string | null;
  /** Called when the user taps "Send code" — should POST /verification/otp. */
  onSendOtp: () => Promise<{ ok: boolean; expires_at?: string; error?: string }>;
  /** Called when the user submits — should POST /verification or PUT /verification/mine. */
  onSubmit: (payload: {
    role: SelectableRole;
    full_name: string;
    student_id: string;
    department_id: string | null;
    course_id: string | null;
    year_level?: string | null;
    birthdate: string;
    otp_code: string;
  }) => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>;
  /**
   * Called when the user chooses to verify later. Verification is optional at
   * signup, so the form offers a way into the app while the profile stays
   * unverified (and posting stays locked server-side).
   */
  onSkip?: () => void;
  /** Optional callback to switch role in onboarding step pagination. */
  onChangeRole?: () => void;
  /** Render without outer SafeAreaView/ScrollView when embedded in onboarding shell. */
  embedded?: boolean;
};

export default function VerificationForm({
  role,
  fields,
  schoolAccount,
  initialValues,
  fullNameLocked,
  requestStatus,
  declineNote,
  onSendOtp,
  onSubmit,
  onSkip,
  onChangeRole,
  embedded = false,
}: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isLandscape = width >= 768;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [academicLevels, setAcademicLevels] = useState<SelectOption[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState({ departments: false, courses: false, levels: false });

  const [form, setForm] = useState<Record<string, string>>({
    full_name: initialValues.full_name ?? "",
    student_id: initialValues.student_id ?? "",
    department_id: initialValues.department_id ?? "",
    course_id: initialValues.course_id ?? "",
    year_level: initialValues.year_level ?? "",
    birthdate: initialValues.birthdate ?? "",
    otp_code: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpExpiresAt, setOtpExpiresAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  const isSuperadmin = role === "superadmin";

  const textInputRefs = useRef<Record<string, ComponentRef<typeof TextInput> | null>>({});

  const fieldDefs = useMemo(
    () =>
      buildFieldDefs(fields, role as any, departments, courses, academicLevels.map((l) => l.value), fullNameLocked),
    [fields, role, departments, courses, academicLevels, fullNameLocked]
  );

  const textKeys = useMemo(
    () =>
      fieldDefs
        .filter((d) => !d.options?.length && d.key !== "birthdate" && !d.locked)
        .map((d) => d.key),
    [fieldDefs]
  );

  const canEdit = requestStatus === "declined" || requestStatus === "unverified" || requestStatus === null;
  const isPending = requestStatus === "pending";
  const isApproved = requestStatus === "approved";

  // Load catalog on mount
  const loadCatalog = useCallback(async () => {
    setLoadingCatalog((l) => ({ ...l, departments: true }));
    try {
      const data = await fetchDepartments();
      setDepartments(data);
    } finally {
      setLoadingCatalog((l) => ({ ...l, departments: false }));
    }
  }, []);

  const loadCoursesForDept = useCallback(
    async (deptId: string) => {
      if (!deptId) {
        setCourses([]);
        return;
      }
      setLoadingCatalog((l) => ({ ...l, courses: true }));
      try {
        const data = await fetchCourses(deptId);
        setCourses(data);
      } finally {
        setLoadingCatalog((l) => ({ ...l, courses: false }));
      }
    },
    []
  );

  const loadLevels = useCallback(async () => {
    setLoadingCatalog((l) => ({ ...l, levels: true }));
    try {
      const data = await fetchAcademicLevels();
      setAcademicLevels(data.map((lvl) => ({ value: lvl.name, label: lvl.name })));
    } catch {
      setAcademicLevels([]);
    } finally {
      setLoadingCatalog((l) => ({ ...l, levels: false }));
    }
  }, []);

  // Initial catalog load
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCatalog();
    loadLevels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload courses when department changes
  const lastDeptRef = useRef<string | null>(null);
  useEffect(() => {
    if (form.department_id !== lastDeptRef.current) {
      lastDeptRef.current = form.department_id;
      loadCoursesForDept(form.department_id);
    }
  }, [form.department_id, loadCoursesForDept]);

  const validate = useCallback(
    (key: keyof typeof form, value: string) => {
      const def = fieldDefs.find((d) => d.key === key);
      if (!def) return null;
      return validateAll([def], { [key]: value })[key] || null;
    },
    [fieldDefs]
  );

  const handleChange = (key: keyof typeof form, value: string) => {
    let cleanVal = value;
    if (key === "student_id") {
      cleanVal = value.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    } else if (key === "otp_code") {
      cleanVal = value.replace(/\D/g, "").slice(0, 6);
    } else if (key === "full_name") {
      cleanVal = value.replace(/[^\w\s.-]/gi, "");
    }
    setForm((f) => ({
      ...f,
      [key]: cleanVal,
      ...(key === "department_id" && cleanVal !== f.department_id ? { course_id: "" } : {}),
    }));
    const err = validate(key, cleanVal);
    setErrors((e) => ({
      ...e,
      [key]: err ?? "",
      ...(key === "department_id" ? { course_id: "" } : {}),
    }));
  };

  const handleBlur = (key: keyof typeof form) => {
    setTouched((t) => ({ ...t, [key]: true }));
    const err = validate(key, form[key] ?? "");
    setErrors((e) => ({ ...e, [key]: err ?? "" }));
  };

  const runValidation = () => {
    const vals: Record<string, string> = {};
    for (const def of fieldDefs) {
      vals[def.key] = form[def.key] ?? "";
    }
    const errs = validateAll(fieldDefs, vals);
    setErrors(errs);
    setTouched(
      Object.fromEntries(fieldDefs.map((d) => [d.key, true]))
    );
    return Object.keys(errs).length === 0;
  };

  const handleSendOtp = async () => {
    setSubmitting(true);
    try {
      const res = await onSendOtp();
      if (res.ok) {
        setOtpSent(true);
        setOtpExpiresAt(res.expires_at ?? null);
      } else {
        setNotice({ title: "Could not send code", message: res.error ?? "Try again in a moment." });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!runValidation()) return;

    // OTP code validation — required only for non-school accounts
    let otp = "";
    if (!schoolAccount) {
      otp = form.otp_code?.trim() ?? "";
      if (!otp) {
        setErrors((e) => ({ ...e, otp_code: "Enter the 6-digit code" }));
        setTouched((t) => ({ ...t, otp_code: true }));
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        setErrors((e) => ({ ...e, otp_code: "Code must be 6 digits" }));
        setTouched((t) => ({ ...t, otp_code: true }));
        return;
      }
    } else if (form.otp_code?.trim()) {
      otp = form.otp_code.trim();
    }

    setSubmitting(true);
    try {
      const rawBirthdate = form.birthdate?.trim() ?? "";
      let birthdateFormatted = rawBirthdate;
      const mdy = rawBirthdate.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
      if (mdy) {
        birthdateFormatted = `${mdy[3]}-${mdy[1]}-${mdy[2]}`;
      }

      const payload = {
        role: role as SelectableRole,
        full_name: form.full_name?.trim() ?? "",
        student_id: form.student_id?.trim().toUpperCase() ?? "",
        department_id: form.department_id || null,
        course_id: form.course_id || null,
        year_level: form.year_level?.trim() || undefined,
        birthdate: birthdateFormatted,
        otp_code: otp,
      };

      const res = await onSubmit(payload);
      if (res.ok) {
        setNotice({
          title: "Submitted",
          message: "Your verification request has been sent for review.",
        });
        // The parent will refresh and navigate
      } else if (res.fields) {
        // Server validation errors with field paths
        setErrors(res.fields);
        setTouched(
          Object.fromEntries(Object.keys(res.fields).map((k) => [k, true]))
        );
      } else {
        setNotice({ title: "Submission failed", message: res.error ?? "Try again." });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fieldError = (key: string) => (touched[key] && errors[key] ? errors[key] : undefined);

  // Superadmin never verifies — show a notice instead of the form
  if (isSuperadmin) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.surfacePage, alignItems: "center", justifyContent: "center" }}
      >
        <Card style={{ padding: SPACE.x8, maxWidth: 400, width: "100%" }}>
          <View style={{ alignItems: "center", gap: SPACE.x4 }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: RADIUS.xl,
                backgroundColor: colors.brandWash,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Shield size={28} color={colors.brand} strokeWidth={2} />
            </View>
            <Text style={{ ...TYPE.h1, color: colors.ink, textAlign: "center" }}>Superadmin access</Text>
            <Text style={{ ...TYPE.body, color: colors.inkSoft, textAlign: "center" }}>
              Superadmin accounts do not require verification. You have full access already.
            </Text>
          </View>
        </Card>
      </SafeAreaView>
    );
  }

  // Pending state — read-only summary
  if (isPending) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfacePage }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: SPACE.x6 }}>
          <Reveal style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>
            <Card style={{ padding: SPACE.x8 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: RADIUS.lg,
                  backgroundColor: colors.accentWash,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: SPACE.x5,
                  alignSelf: "center",
                }}
              >
                <Clock size={24} color={colors.warning} strokeWidth={2} />
              </View>
              <Text style={{ ...TYPE.h1, color: colors.ink, textAlign: "center" }}>Verification under review</Text>
              <Text style={{ ...TYPE.body, color: colors.inkSoft, marginTop: SPACE.x2, textAlign: "center" }}>
                Your request has been submitted. A reviewer will check your details and get back to you soon.
              </Text>

              <View
                style={{
                  marginTop: SPACE.x6,
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.panelInset,
                  padding: SPACE.x4,
                }}
              >
                <Text style={{ ...TYPE.micro, color: colors.inkFaint, marginBottom: SPACE.x3 }}>Submitted details</Text>
                {fieldDefs.map((def) => (
                  <View
                    key={def.key}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: SPACE.x4,
                      paddingVertical: SPACE.x2,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.line,
                    }}
                  >
                    <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>{def.label}</Text>
                    <Text
                      style={{ ...TYPE.caption, fontWeight: "600", color: colors.ink, flexShrink: 1, textAlign: "right" }}
                      numberOfLines={1}
                    >
                      {form[def.key] ?? "—"}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={{ marginTop: SPACE.x6 }}>
                <Button
                  label="Back to app"
                  variant="secondary"
                  fullWidth
                  onPress={() => {}}
                />
              </View>
            </Card>
          </Reveal>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Approved state
  if (isApproved) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfacePage }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: SPACE.x6 }}>
          <Reveal style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>
            <Card style={{ padding: SPACE.x8, alignItems: "center" }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: RADIUS.xl,
                  backgroundColor: colors.successSurface,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: SPACE.x5,
                }}
              >
                <CheckCircle2 size={28} color={colors.success} strokeWidth={2} />
              </View>
              <Text style={{ ...TYPE.h1, color: colors.ink, textAlign: "center" }}>You&apos;re verified</Text>
              <Text
                style={{
                  ...TYPE.body,
                  color: colors.inkSoft,
                  textAlign: "center",
                  marginTop: SPACE.x2,
                  maxWidth: 380,
                }}
              >
                Your identity has been verified. You now have full access to post, message, and connect.
              </Text>
              <View style={{ marginTop: SPACE.x6, alignSelf: "stretch" }}>
                <Button label="Continue to app" fullWidth size="lg" onPress={() => {}} />
              </View>
            </Card>
          </Reveal>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Unverified or declined — editable form
  const formContent = (
    <View
      style={{
        width: "100%",
        maxWidth: isLandscape ? 820 : 540,
        alignSelf: "center",
        paddingHorizontal: isLandscape ? 0 : SPACE.x4,
      }}
    >
      <Reveal>
        {!embedded ? (
          <View style={{ alignItems: "center", marginBottom: isLandscape ? SPACE.x4 : SPACE.x6 }}>
            <View
              style={{
                width: isLandscape ? 52 : 64,
                height: isLandscape ? 52 : 64,
                borderRadius: isLandscape ? 26 : 32,
                backgroundColor: "#FFFFFF",
                borderWidth: 2,
                borderColor: colors.line,
                alignItems: "center",
                justifyContent: "center",
                padding: 4,
                marginBottom: SPACE.x3,
                overflow: "hidden",
              }}
            >
              <Image
                source={require("../../../assets/images/logo-seal.png")}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
                accessibilityLabel="LCCB Connect seal"
              />
            </View>
            <Text style={{ ...TYPE.h1, fontSize: isLandscape ? 22 : undefined, color: colors.ink, textAlign: "center" }}>
              {requestStatus === "declined" ? "Resubmit verification" : "Verify your identity"}
            </Text>
            <Text
              style={{
                ...TYPE.body,
                color: colors.inkSoft,
                textAlign: "center",
                marginTop: SPACE.x1,
                maxWidth: 460,
              }}
            >
              {requestStatus === "declined"
                ? "Correct the information below and resubmit for review."
                : "Enter your details so a reviewer can verify your identity."}
            </Text>
          </View>
        ) : null}

        <Card style={{ padding: isLandscape ? SPACE.x5 : SPACE.x6 }}>
          {isLandscape && embedded ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: SPACE.x4,
                paddingBottom: SPACE.x3,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.h2, color: colors.ink }}>
                  {requestStatus === "declined" ? "Resubmit verification" : "Identity details"}
                </Text>
                <Text style={{ ...TYPE.caption, color: colors.inkSoft, marginTop: 2 }}>
                  {requestStatus === "declined"
                    ? "Correct the information below and resubmit for review."
                    : "Complete all required fields so a reviewer can verify your account."}
                </Text>
              </View>
              {onChangeRole ? (
                <Button
                  label="Change role"
                  size="sm"
                  variant="secondary"
                  onPress={onChangeRole}
                />
              ) : null}
            </View>
          ) : null}

          {requestStatus === "declined" && declineNote ? (
            <View
              style={{
                flexDirection: "row",
                gap: SPACE.x3,
                padding: SPACE.x3,
                borderRadius: RADIUS.md,
                borderWidth: 1,
                borderColor: colors.accent,
                backgroundColor: colors.accentWash,
                marginBottom: SPACE.x4,
              }}
            >
              <AlertCircle size={16} color={colors.accentText} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...TYPE.micro, color: colors.accentText, marginBottom: 2 }}>Reviewer note</Text>
                <Text style={{ ...TYPE.caption, color: colors.ink, lineHeight: 18 }}>{declineNote}</Text>
              </View>
            </View>
          ) : null}

          <View
            style={
              isLandscape
                ? { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }
                : undefined
            }
          >
            {fieldDefs.map((def) => {
              const isSelect = Array.isArray(def.options);
              const isCourseField = def.key === "course_id";
              const missingDept = isCourseField && !form.department_id;
              const disabled =
                !canEdit ||
                missingDept ||
                loadingCatalog.departments ||
                loadingCatalog.courses ||
                loadingCatalog.levels;

              const cellStyle = isLandscape ? { width: "48.5%" as const } : undefined;

              if (isSelect) {
                return (
                  <View key={def.key} style={[{ marginBottom: isLandscape ? SPACE.x3 : SPACE.x4 }, cellStyle]}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: SPACE.x2,
                        marginBottom: SPACE.x1,
                      }}
                    >
                      <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: "600", color: colors.textSecondary }}>
                        {def.label}
                      </Text>
                    </View>
                    <SelectField
                      value={(form[def.key] as string) || null}
                      options={def.options || []}
                      onChange={(v) => handleChange(def.key, v)}
                      placeholder={missingDept ? "Select a department first" : def.placeholder}
                      disabled={disabled}
                      loading={
                        def.key === "department_id"
                          ? loadingCatalog.departments
                          : isCourseField
                            ? loadingCatalog.courses
                            : loadingCatalog.levels
                      }
                      error={!!fieldError(def.key)}
                      emptyText={
                        missingDept
                          ? "Select a department first"
                          : isCourseField
                            ? "No courses in this department"
                            : "No options available"
                      }
                    />
                    {fieldError(def.key) ? (
                      <Text
                        style={{
                          ...TYPE.caption,
                          color: colors.destructiveText,
                          marginTop: SPACE.x1,
                        }}
                      >
                        {fieldError(def.key)}
                      </Text>
                    ) : null}
                  </View>
                );
              }

              if (def.key === "birthdate") {
                return (
                  <View key={def.key} style={cellStyle}>
                    <DatePickerField
                      label={def.label}
                      value={form.birthdate || ""}
                      onChange={(v) => handleChange("birthdate", v)}
                      placeholder="YYYY-MM-DD"
                      hint={def.locked ? def.lockHint : "Pick from calendar or type YYYY-MM-DD"}
                      error={fieldError("birthdate")}
                      maxDate={new Date()}
                      editable={canEdit && !def.locked}
                    />
                  </View>
                );
              }

              const textIndex = textKeys.indexOf(def.key);
              const nextKey =
                textIndex >= 0 && textIndex < textKeys.length - 1 ? textKeys[textIndex + 1] : null;

              return (
                <View key={def.key} style={cellStyle}>
                  <TextField
                    ref={(node) => {
                      textInputRefs.current[def.key] = node;
                    }}
                    label={def.label}
                    value={form[def.key] ?? ""}
                    onChangeText={(v) => handleChange(def.key, v)}
                    onBlur={() => handleBlur(def.key)}
                    placeholder={def.placeholder}
                    secureTextEntry={def.key === "otp_code"}
                    keyboardType={def.keyboardType}
                    autoCapitalize={def.autoCapitalize}
                    editable={canEdit && !def.locked}
                    error={fieldError(def.key)}
                    hint={def.locked ? def.lockHint : def.patternHint}
                    returnKeyType={nextKey ? "next" : "done"}
                    blurOnSubmit={false}
                    onSubmitEditing={() => {
                      if (nextKey) {
                        textInputRefs.current[nextKey]?.focus();
                      } else if (!schoolAccount && textInputRefs.current["otp_code"]) {
                        textInputRefs.current["otp_code"]?.focus();
                      } else if (canEdit && !submitting) {
                        void handleSubmit();
                      }
                    }}
                  />
                </View>
              );
            })}
          </View>

          {!schoolAccount && (
            <View style={{ marginBottom: SPACE.x3 }}>
              <TextField
                ref={(node) => {
                  textInputRefs.current["otp_code"] = node;
                }}
                label="Verification code"
                value={form.otp_code ?? ""}
                onChangeText={(v) => handleChange("otp_code", v)}
                onBlur={() => handleBlur("otp_code")}
                placeholder="Enter 6-digit code"
                keyboardType="number-pad"
                maxLength={6}
                editable={canEdit}
                error={fieldError("otp_code")}
                hint={
                  otpSent
                    ? "Code sent to your email. Check inbox or spam."
                    : "Tap Send code to receive a 6-digit verification code."
                }
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (otpSent && canEdit && !submitting) {
                    void handleSubmit();
                  }
                }}
                right={
                  <Button
                    size="sm"
                    variant={otpSent ? "secondary" : "primary"}
                    label={otpSent ? "Resend code" : "Send code"}
                    onPress={handleSendOtp}
                    loading={submitting}
                    disabled={!canEdit || submitting}
                  />
                }
              />
            </View>
          )}

          <View
            style={
              isLandscape && canEdit && onSkip
                ? { flexDirection: "row", alignItems: "center", gap: SPACE.x3, marginTop: SPACE.x2 }
                : { marginTop: SPACE.x2 }
            }
          >
            {isLandscape && canEdit && onSkip ? (
              <View style={{ flex: 1 }}>
                <Button
                  label="Skip for now"
                  variant="secondary"
                  fullWidth
                  size="lg"
                  disabled={submitting}
                  onPress={onSkip}
                  accessibilityLabel="Skip identity verification for now"
                />
              </View>
            ) : null}
            <View style={isLandscape ? { flex: 2 } : undefined}>
              <Button
                label={
                  requestStatus === "declined"
                    ? "Resubmit for verification"
                    : "Submit for verification"
                }
                size="lg"
                fullWidth
                loading={submitting}
                disabled={
                  !canEdit ||
                  submitting ||
                  (!schoolAccount && (form.otp_code?.trim()?.length ?? 0) !== 6)
                }
                onPress={handleSubmit}
              />
            </View>
          </View>

          {!schoolAccount && !otpSent && (form.otp_code?.trim()?.length ?? 0) !== 6 && canEdit && (
            <Text
              style={{
                ...TYPE.caption,
                color: colors.inkFaint,
                textAlign: "center",
                marginTop: SPACE.x2,
              }}
            >
              Tap Send code to receive a 6-digit code at your email.
            </Text>
          )}

          {!isLandscape && canEdit && onSkip ? (
            <View style={{ marginTop: SPACE.x2 }}>
              <Button
                label="Skip for now"
                variant="ghost"
                fullWidth
                disabled={submitting}
                onPress={onSkip}
                accessibilityLabel="Skip identity verification for now"
              />
              <Text
                style={{
                  ...TYPE.caption,
                  color: colors.inkFaint,
                  textAlign: "center",
                  lineHeight: 18,
                  marginTop: SPACE.x1,
                }}
              >
                You can verify later. Posting stays locked until a department admin confirms
                your identity.
              </Text>
            </View>
          ) : null}
        </Card>
      </Reveal>
    </View>
  );

  const modalEl = (
    <Modal visible={!!notice} onClose={() => setNotice(null)} maxWidth={440} accessibilityLabel={notice?.title ?? "Notice"}>
      <View style={{ padding: SPACE.x6 }}>
        <Text style={{ ...TYPE.h2, color: colors.ink }}>{notice?.title}</Text>
        <Text style={{ ...TYPE.body, color: colors.inkSoft, marginTop: SPACE.x2 }}>{notice?.message}</Text>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: SPACE.x5 }}>
          <Button label="Got it" onPress={() => setNotice(null)} />
        </View>
      </View>
    </Modal>
  );

  if (embedded || isLandscape) {
    return (
      <View style={{ width: "100%" }}>
        {formContent}
        {modalEl}
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfacePage }} edges={["top"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: SPACE.x6 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {formContent}
        </ScrollView>
      </KeyboardAvoidingView>
      {modalEl}
    </SafeAreaView>
  );
}