import {
  View,
  Text,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  Alert,
  useWindowDimensions,
} from "react-native";
import { AppImage } from "../src/components/AppImage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState } from "react";
/* router unused - back navigation happens via safeBack() */
import { useAuth } from "../src/contexts/AuthContext";
import { useTheme } from "../src/contexts/ThemeContext";
import { useToast } from "../src/contexts/ToastContext";
import { pickImage, uploadToStorage, MAX_UPLOAD_BYTES } from "../src/lib/upload";
import { ArrowLeft, Camera, X, Check } from "lucide-react-native";
import { apiFetch, deleteAvatar } from "../src/lib/api";
import { resolveFileUrl } from "../src/lib/files";
import { safeBack } from "../src/lib/navigation";
import { RADIUS, SPACE, TYPE } from "../src/lib/tokens";
import Button, { IconButton } from "../src/components/ui/Button";
import Card from "../src/components/ui/Card";
import Modal from "../src/components/ui/Modal";
import TextField from "../src/components/ui/TextField";

function ReadOnlyField({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ marginBottom: SPACE.x4 }}>
      <Text
        style={{
          fontSize: 13,
          lineHeight: 18,
          fontWeight: "600",
          color: colors.textSecondary,
          marginBottom: SPACE.x2,
        }}
      >
        {label}
      </Text>
      <View
        style={{
          backgroundColor: colors.surfaceSunken,
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: colors.line,
          paddingHorizontal: SPACE.x3,
          paddingVertical: SPACE.x3,
        }}
      >
        <Text style={{ ...TYPE.body, fontWeight: "600", color: colors.ink }}>{value}</Text>
        {hint ? (
          <Text style={{ ...TYPE.caption, color: colors.inkFaint, marginTop: 4 }}>{hint}</Text>
        ) : null}
      </View>
    </View>
  );
}

export default function EditProfileScreen() {
  const { profile, session, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const isLandscape = width >= 768;

  const [bio, setBio] = useState(profile?.bio || "");
  const [yearLevel, setYearLevel] = useState(profile?.year_level || "");
  const [skills, setSkills] = useState<string[]>(profile?.skills || []);
  const [newSkill, setNewSkill] = useState("");

  const [contactEmail, setContactEmail] = useState(profile?.contact_email || "");
  const [facebookUrl, setFacebookUrl] = useState(profile?.facebook_url || "");
  const [instagramUrl, setInstagramUrl] = useState(profile?.instagram_url || "");
  const [twitterUrl, setTwitterUrl] = useState(profile?.twitter_url || "");
  const [relationshipStatus, setRelationshipStatus] = useState(profile?.relationship_status || "");
  const [gender, setGender] = useState(profile?.gender || "");

  const [avatarUri, setAvatarUri] = useState<string | null>(
    resolveFileUrl(profile?.avatar_url) || null
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handlePickImage = async () => {
    const file = await pickImage();
    if (file) {
      setAvatarUri(file.uri);
    }
  };

  const handleRemoveAvatar = () => {
    Alert.alert(
      "Remove profile photo",
      "Remove your custom profile photo? If you signed in with Google, your Google picture may return on next login.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setRemovingAvatar(true);
            try {
              await deleteAvatar();
              setAvatarUri(null);
              await refreshProfile();
              showToast({ message: "Profile photo removed", tone: "success" });
            } catch (err: any) {
              showToast({ message: err.message || "Failed to remove photo", tone: "error" });
            } finally {
              setRemovingAvatar(false);
            }
          },
        },
      ]
    );
  };

  const handleSave = async () => {
    if (!session?.user) return;

    setSaving(true);
    try {
      // If the user picked a new image (and it's a local file URI, not a remote http URL)
      let finalAvatarKey: string | null = null;
      if (avatarUri && !avatarUri.startsWith("http")) {
        setUploadingImage(true);
        const path = `avatars/${session.user.id}-${Date.now()}.jpg`;
        const uploaded = await uploadToStorage(
          avatarUri,
          "avatars",
          path,
          "image/jpeg",
          MAX_UPLOAD_BYTES.avatar
        );
        if (uploaded) finalAvatarKey = uploaded.key;
        setUploadingImage(false);
      }

      const res = await apiFetch(`/users/${session.user.id}`, {
        method: "PUT",
        body: JSON.stringify({
          bio: bio.trim(),
          year_level: yearLevel.trim(),
          skills: skills,
          contact_email: contactEmail.trim() || null,
          facebook_url: facebookUrl.trim() || null,
          instagram_url: instagramUrl.trim() || null,
          twitter_url: twitterUrl.trim() || null,
          relationship_status: relationshipStatus.trim() || null,
          gender: gender.trim() || null,
          // Only sent when a new avatar was uploaded: the server stores object
          // keys, and the existing (URL-rendered) value must not be echoed back.
          ...(finalAvatarKey ? { avatar_url: finalAvatarKey } : {}),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to update profile via backend");
      }

      await refreshProfile();

      // Show success confirmation toast and dismiss modal
      showToast({ message: "Profile updated successfully.", tone: "success" });
      safeBack("/(tabs)/profile");
    } catch (error: any) {
      setNotice(error.message || "Something went wrong while saving your profile.");
      setSaving(false);
      setUploadingImage(false);
    }
  };

  const addSkill = () => {
    const trimmed = newSkill.trim().slice(0, 50);
    if (!trimmed) return;
    if (skills.length >= 30) {
      setNotice("You can add at most 30 skills.");
      return;
    }
    if (skills.includes(trimmed)) {
      setNewSkill("");
      return;
    }
    setSkills([...skills, trimmed]);
    setNewSkill("");
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: colors.surfacePage }}
    >
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        {/* Header */}
        <View
          style={{
            backgroundColor: colors.panel,
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: isLandscape ? 1020 : 640,
              alignSelf: "center",
              flexDirection: "row",
              alignItems: "center",
              gap: SPACE.x3,
              paddingHorizontal: SPACE.x4,
              minHeight: 64,
            }}
          >
            <IconButton icon={ArrowLeft} label="Back to profile" onPress={() => safeBack("/(tabs)/profile")} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ ...TYPE.micro, color: colors.inkFaint }}>Account</Text>
              <Text style={{ ...TYPE.h2, color: colors.ink }}>Edit profile</Text>
            </View>
            <View style={{ justifyContent: "center", alignItems: "center" }}>
              <Button
                label="Save"
                size="sm"
                icon={Check}
                onPress={() => void handleSave()}
                loading={saving || uploadingImage}
                disabled={saving || uploadingImage}
              />
            </View>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View
            style={{
              width: "100%",
              maxWidth: isLandscape ? 1020 : 640,
              alignSelf: "center",
              padding: SPACE.x4,
              paddingBottom: SPACE.x10,
              flexDirection: isLandscape ? "row" : "column",
              alignItems: isLandscape ? "flex-start" : "stretch",
              gap: SPACE.x5,
            }}
          >
            {/* Left column (Landscape) / Top section (Mobile): Avatar card */}
            <Card
              style={{
                width: isLandscape ? 300 : "100%",
                alignItems: "center",
              }}
            >
              <Pressable
                onPress={() => void handlePickImage()}
                accessibilityRole="button"
                accessibilityLabel="Change profile photo"
                onFocus={() => {}}
                style={({ pressed }) => ({
                  width: 112,
                  height: 112,
                  borderRadius: 56,
                  backgroundColor: colors.surfaceSunken,
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  borderWidth: 4,
                  borderColor: colors.surface,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                {avatarUri ? (
                  <AppImage source={{ uri: resolveFileUrl(avatarUri) || avatarUri }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                ) : (
                  <Camera color={colors.inkFaint} size={32} />
                )}
                <View
                  style={{
                    position: "absolute",
                    bottom: 0,
                    width: "100%",
                    backgroundColor: colors.surfaceOverlay,
                    paddingVertical: 5,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: colors.textOnBrandSolid,
                      fontSize: 10,
                      fontWeight: "700",
                      textTransform: "uppercase",
                      letterSpacing: 0.8,
                    }}
                  >
                    Edit
                  </Text>
                </View>
              </Pressable>

              <Text style={{ ...TYPE.h3, color: colors.ink, marginTop: SPACE.x3, textAlign: "center" }}>
                {profile?.full_name || "Your Profile"}
              </Text>
              <Text style={{ ...TYPE.caption, color: colors.inkFaint, marginTop: 2, textAlign: "center" }}>
                {[profile?.department_name, yearLevel || profile?.year_level].filter(Boolean).join(" · ") || "Student"}
              </Text>

              <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "center", gap: SPACE.x2, marginTop: SPACE.x3 }}>
                <Text style={{ ...TYPE.caption, color: colors.inkFaint }}>
                  Tap photo to update
                </Text>
                {avatarUri ? (
                  <Pressable
                    onPress={handleRemoveAvatar}
                    accessibilityRole="button"
                    accessibilityLabel="Remove profile photo"
                    disabled={removingAvatar}
                    style={({ pressed }) => ({
                      paddingHorizontal: SPACE.x2,
                      paddingVertical: 2,
                      borderRadius: RADIUS.sm,
                      backgroundColor: colors.surfaceSunken,
                      opacity: pressed || removingAvatar ? 0.6 : 1,
                    })}
                  >
                    <Text style={{ ...TYPE.caption, color: colors.coral, fontWeight: "600" }}>
                      {removingAvatar ? "Removing..." : "Remove"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Card>

            {/* Right column (Landscape) / Main stack (Mobile) */}
            <View style={{ flex: isLandscape ? 1 : undefined, minWidth: 0, width: isLandscape ? undefined : "100%" }}>
              <Card>
                <View style={{ flexDirection: isLandscape ? "row" : "column", gap: isLandscape ? SPACE.x4 : 0 }}>
                  <View style={{ flex: isLandscape ? 1 : undefined }}>
                    <ReadOnlyField
                      label="Full name"
                      value={profile?.full_name || "—"}
                      hint="Set during signup; contact an administrator to change it."
                    />
                  </View>
                  <View style={{ flex: isLandscape ? 1 : undefined }}>
                    <ReadOnlyField
                      label="Department & course"
                      value={profile?.department_name || "—"}
                      hint={profile?.course_name || "Assigned by administrators."}
                    />
                  </View>
                </View>

                <TextField
                  label="Bio"
                  value={bio}
                  onChangeText={setBio}
                  placeholder="Tell us about yourself…"
                  multiline
                  maxLength={500}
                  minHeight={110}
                  hint={`${bio.length}/500`}
                  autoCapitalize="sentences"
                />

                <TextField
                  label="Year level"
                  value={yearLevel}
                  onChangeText={setYearLevel}
                  placeholder="e.g. 3rd Year"
                  autoCapitalize="words"
                />

              <View>
                <Text
                  style={{
                    fontSize: 13,
                    lineHeight: 18,
                    fontWeight: "600",
                    color: colors.textSecondary,
                    marginBottom: SPACE.x2,
                  }}
                >
                  Skills
                </Text>
                <View
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: colors.inputBorder,
                    padding: SPACE.x3,
                  }}
                >
                  {skills.length > 0 ? (
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        gap: SPACE.x2,
                        marginBottom: SPACE.x3,
                      }}
                    >
                      {skills.map((skill, index) => (
                        <View
                          key={`${skill}-${index}`}
                          style={{
                            backgroundColor: colors.brandWash,
                            paddingHorizontal: SPACE.x3,
                            paddingVertical: 6,
                            borderRadius: RADIUS.pill,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: SPACE.x2,
                          }}
                        >
                          <Text style={{ ...TYPE.caption, fontWeight: "600", color: colors.brand }}>
                            {skill}
                          </Text>
                          <Pressable
                            onPress={() => setSkills(skills.filter((_, i) => i !== index))}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${skill}`}
                            hitSlop={6}
                            style={({ pressed }) => ({
                              borderRadius: 9,
                              padding: 2,
                              backgroundColor: colors.panel,
                              opacity: pressed ? 0.6 : 1,
                            })}
                          >
                            <X color={colors.brand} size={12} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <TextInput
                    style={{
                      color: colors.ink,
                      fontSize: 15,
                      fontWeight: "500",
                      paddingVertical: SPACE.x1,
                      outlineStyle: "none",
                    } as any}
                    value={newSkill}
                    onChangeText={setNewSkill}
                    placeholder="e.g. React Native (press enter to add)"
                    placeholderTextColor={colors.textTertiary}
                    accessibilityLabel="Add a skill"
                    onSubmitEditing={addSkill}
                    returnKeyType="done"
                  />
                </View>
                <Text style={{ ...TYPE.caption, color: colors.inkFaint, marginTop: SPACE.x2 }}>
                  Press enter after each skill to add it.
                </Text>
              </View>
            </Card>

            {/* Personal details */}
            <Card style={{ marginTop: SPACE.x4 }}>
              <Text style={{ ...TYPE.h3, color: colors.ink, marginBottom: SPACE.x3 }}>
                Personal details
              </Text>
              <View style={{ flexDirection: isLandscape ? "row" : "column", gap: isLandscape ? SPACE.x4 : 0 }}>
                <View style={{ flex: isLandscape ? 1 : undefined }}>
                  <TextField
                    label="Relationship status"
                    value={relationshipStatus}
                    onChangeText={setRelationshipStatus}
                    placeholder="e.g. Single, In a relationship, Married…"
                    autoCapitalize="sentences"
                  />
                </View>
                <View style={{ flex: isLandscape ? 1 : undefined }}>
                  <TextField
                    label="Gender"
                    value={gender}
                    onChangeText={setGender}
                    placeholder="e.g. Male, Female, Non-binary, Prefer not to say…"
                    autoCapitalize="sentences"
                  />
                </View>
              </View>
            </Card>

            {/* Contact info & social links */}
            <Card style={{ marginTop: SPACE.x4 }}>
              <Text style={{ ...TYPE.h3, color: colors.ink, marginBottom: SPACE.x3 }}>
                Contact info & social links
              </Text>
              <View style={{ flexDirection: isLandscape ? "row" : "column", gap: isLandscape ? SPACE.x4 : 0 }}>
                <View style={{ flex: isLandscape ? 1 : undefined }}>
                  <TextField
                    label="Contact email"
                    value={contactEmail}
                    onChangeText={setContactEmail}
                    placeholder="e.g. personal@email.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    hint="Alternative personal email for peers"
                  />
                </View>
                <View style={{ flex: isLandscape ? 1 : undefined }}>
                  <TextField
                    label="Facebook"
                    value={facebookUrl}
                    onChangeText={setFacebookUrl}
                    placeholder="e.g. facebook.com/username or username"
                    autoCapitalize="none"
                    hint="Facebook profile link or handle"
                  />
                </View>
              </View>
              <View style={{ flexDirection: isLandscape ? "row" : "column", gap: isLandscape ? SPACE.x4 : 0 }}>
                <View style={{ flex: isLandscape ? 1 : undefined }}>
                  <TextField
                    label="Instagram"
                    value={instagramUrl}
                    onChangeText={setInstagramUrl}
                    placeholder="e.g. @username or instagram.com/username"
                    autoCapitalize="none"
                    hint="Instagram handle or link"
                  />
                </View>
                <View style={{ flex: isLandscape ? 1 : undefined }}>
                  <TextField
                    label="Twitter / X"
                    value={twitterUrl}
                    onChangeText={setTwitterUrl}
                    placeholder="e.g. @username or x.com/username"
                    autoCapitalize="none"
                    hint="Twitter or X handle or link"
                  />
                </View>
              </View>
            </Card>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>

      <Modal
        visible={!!notice}
        onClose={() => setNotice(null)}
        maxWidth={440}
        accessibilityLabel="Could not save profile"
      >
        <View style={{ padding: SPACE.x6 }}>
          <Text style={{ ...TYPE.h2, color: colors.ink }}>Could not save profile</Text>
          <Text style={{ ...TYPE.body, color: colors.inkSoft, marginTop: SPACE.x2 }}>{notice}</Text>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: SPACE.x5 }}>
            <Button label="Got it" onPress={() => setNotice(null)} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
