import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { Building2, GraduationCap, Plus, Layers, MoreVertical, Pencil, Ban, CheckCircle2 } from "lucide-react-native";
import { apiFetch } from "../../src/lib/api";
import { useTheme } from "../../src/contexts/ThemeContext";
import type { Department, Course } from "../../src/types";
import PageHeader from "../../src/components/admin/PageHeader";
import Modal from "../../src/components/ui/Modal";
import Button from "../../src/components/ui/Button";

interface AcademicLevel {
  id: string;
  name: string;
  code?: string | null;
  sort_order?: number;
  is_active: boolean;
}

/**
 * Admin catalog management (Messaging_plan.md §3).
 *
 * Departments and courses are admin-managed runtime data — this is where they
 * are created. There is no delete: entries are deactivated so existing
 * profile/course references stay valid.
 */
export default function AdminDepartmentsScreen() {
  const { colors } = useTheme();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [academicLevels, setAcademicLevels] = useState<AcademicLevel[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [newDept, setNewDept] = useState("");
  const [newCourse, setNewCourse] = useState("");
  const [newLevel, setNewLevel] = useState("");
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<{
    kind: "department" | "level" | "course";
    item: any;
    name: string;
  } | null>(null);

  const adminJson = async (path: string, init: RequestInit) => {
    const res = await apiFetch(path, init);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return body;
  };

  const loadDepartments = useCallback(async () => {
    const res = await apiFetch("/admin/departments");
    if (res.ok) {
      const list = await res.json();
      setDepartments(Array.isArray(list) ? list : []);
    }
  }, []);

  const loadAcademicLevels = useCallback(async () => {
    const res = await apiFetch("/admin/academic-levels");
    if (res.ok) {
      const list = await res.json();
      setAcademicLevels(Array.isArray(list) ? list : []);
    }
  }, []);

  const loadCourses = useCallback(async (deptId: string) => {
    const res = await apiFetch(`/admin/courses?department_id=${deptId}`);
    setCourses(res.ok ? await res.json() : []);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch("/admin/departments").then((res) => (res.ok ? res.json() : [])),
      apiFetch("/admin/academic-levels").then((res) => (res.ok ? res.json() : [])),
    ])
      .then(([deptList, levelsList]) => {
        if (active) {
          setDepartments(Array.isArray(deptList) ? deptList : []);
          setAcademicLevels(Array.isArray(levelsList) ? levelsList : []);
        }
      })
      .catch(() => {
        if (active) setError("Could not load the catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    apiFetch(`/admin/courses?department_id=${selectedId}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => {
        if (active) setCourses(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setCourses([]);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const selected = departments.find((d) => d.id === selectedId) || null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e: any) {
      setError(e.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const addDepartment = () =>
    run(async () => {
      if (!newDept.trim()) return;
      await adminJson("/admin/departments", {
        method: "POST",
        body: JSON.stringify({ name: newDept.trim(), code: null }),
      });
      setNewDept("");
      await loadDepartments();
    });

  const toggleDepartment = (d: Department) =>
    run(async () => {
      await adminJson(`/admin/departments/${d.id}/${d.is_active ? "deactivate" : "activate"}`, {
        method: "POST",
      });
      await loadDepartments();
    });

  const renameDepartment = (d: Department, name: string) =>
    run(async () => {
      const trimmed = name.trim();
      if (!trimmed || trimmed === d.name) return;
      await adminJson(`/admin/departments/${d.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: trimmed }),
      });
      await loadDepartments();
    });

  const addCourse = () =>
    run(async () => {
      if (!selectedId || !newCourse.trim()) return;
      await adminJson("/admin/courses", {
        method: "POST",
        body: JSON.stringify({
          department_id: selectedId,
          name: newCourse.trim(),
          code: null,
        }),
      });
      setNewCourse("");
      await loadCourses(selectedId);
    });

  const toggleCourse = (c: Course) =>
    run(async () => {
      await adminJson(`/admin/courses/${c.id}/${c.is_active ? "deactivate" : "activate"}`, {
        method: "POST",
      });
      if (selectedId) await loadCourses(selectedId);
    });

  const renameCourse = (c: Course, name: string) =>
    run(async () => {
      const trimmed = name.trim();
      if (!trimmed || trimmed === c.name) return;
      await adminJson(`/admin/courses/${c.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: trimmed }),
      });
      if (selectedId) await loadCourses(selectedId);
    });

  const addAcademicLevel = () =>
    run(async () => {
      if (!newLevel.trim()) return;
      await adminJson("/admin/academic-levels", {
        method: "POST",
        body: JSON.stringify({ name: newLevel.trim(), code: null }),
      });
      setNewLevel("");
      await loadAcademicLevels();
    });

  const toggleAcademicLevel = (l: AcademicLevel) =>
    run(async () => {
      await adminJson(`/admin/academic-levels/${l.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: !l.is_active }),
      });
      await loadAcademicLevels();
    });

  const renameAcademicLevel = (l: AcademicLevel, name: string) =>
    run(async () => {
      const trimmed = name.trim();
      if (!trimmed || trimmed === l.name) return;
      await adminJson(`/admin/academic-levels/${l.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: trimmed }),
      });
      await loadAcademicLevels();
    });

  const saveEdit = async () => {
    if (!editingItem) return;
    const { kind, item, name } = editingItem;
    setEditingItem(null);
    if (kind === "department") {
      await renameDepartment(item, name);
    } else if (kind === "level") {
      await renameAcademicLevel(item, name);
    } else {
      await renameCourse(item, name);
    }
  };

  const renderOptionsMenu = (
    menuKey: string,
    kind: "department" | "level" | "course",
    item: { id: string; name: string; is_active: boolean },
    onToggle: () => void
  ) => {
    const isOpen = openMenuKey === menuKey;
    return (
      <View style={{ position: "relative" }}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Options for ${item.name}`}
          onPress={(e: any) => {
            e?.stopPropagation?.();
            setOpenMenuKey(isOpen ? null : menuKey);
          }}
          style={{ padding: 6, borderRadius: 8 }}
        >
          <MoreVertical color={colors.textSecondary} size={17} />
        </TouchableOpacity>
        {isOpen ? (
          <View
            style={{
              position: "absolute",
              right: 0,
              top: 32,
              zIndex: 50,
              minWidth: 140,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surfaceElevated || colors.surface,
              paddingVertical: 4,
              shadowColor: "#000",
              shadowOpacity: 0.2,
              shadowRadius: 8,
              elevation: 6,
            }}
          >
            <TouchableOpacity
              onPress={() => {
                setOpenMenuKey(null);
                setEditingItem({ kind, item, name: item.name });
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Pencil size={14} color={colors.textPrimary} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textPrimary }}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setOpenMenuKey(null);
                onToggle();
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              {item.is_active ? (
                <Ban size={14} color={colors.destructiveText} />
              ) : (
                <CheckCircle2 size={14} color={colors.success} />
              )}
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "600",
                  color: item.is_active ? colors.destructiveText : colors.success,
                }}
              >
                {item.is_active ? "Disable" : "Enable"}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surfacePage }}
      contentContainerStyle={{ padding: 32 }}
      showsVerticalScrollIndicator={false}
    >
      <PageHeader
        eyebrow="Admin console"
        title="Departments and courses"
        description="These drive registration and who can message whom. Entries are deactivated, never deleted."
      />

      {error ? (
        <View
          style={{
            marginBottom: 16,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.destructive,
            backgroundColor: colors.destructiveSurface,
            padding: 14,
          }}
        >
          <Text style={{ fontWeight: "600", color: colors.destructiveText }}>{error}</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        {/* Left column: Departments + Academic Levels stacked cleanly */}
        <View style={{ width: 380, maxWidth: "100%", gap: 24 }}>
          {/* Departments */}
          <View
            style={{
              width: "100%",
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              padding: 24,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
              <Building2 color={colors.primary} size={20} />
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.textPrimary, marginLeft: 8 }}>
                Departments
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              <TextInput
                style={{
                  flex: 1,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.inputBorder,
                  backgroundColor: colors.inputBg,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 13,
                  color: colors.textPrimary,
                }}
                placeholder="Department name"
                placeholderTextColor={colors.textMuted}
                value={newDept}
                onChangeText={setNewDept}
              />
              <TouchableOpacity
                onPress={addDepartment}
                disabled={busy}
                style={{
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  paddingHorizontal: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: busy ? 0.5 : 1,
                }}
              >
                <Plus color={colors.textOnPrimary} size={18} />
              </TouchableOpacity>
            </View>

          {loading ? (
            <ActivityIndicator accessibilityLabel="Loading" color={colors.primary} />
          ) : departments.length === 0 ? (
            <Text style={{ fontSize: 13, fontStyle: "italic", color: colors.textTertiary }}>
              No departments yet.
            </Text>
          ) : (
            departments.map((d) => (
              <TouchableOpacity
                key={d.id}
                onPress={() => {
                  setOpenMenuKey(null);
                  setSelectedId(d.id);
                  setCourses([]);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  marginBottom: 6,
                  borderWidth: 1,
                  borderColor: selectedId === d.id ? colors.primary : colors.divider,
                  backgroundColor: selectedId === d.id ? colors.primarySurface : colors.surfaceSunken,
                  opacity: d.is_active ? 1 : 0.55,
                  zIndex: openMenuKey === `dept:${d.id}` ? 30 : 1,
                }}
              >
                <View style={{ flex: 1, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: colors.textPrimary }} numberOfLines={1}>
                    {d.name}
                  </Text>
                  {!d.is_active ? (
                    <Text style={{ fontSize: 11, fontWeight: "600", color: colors.textTertiary }}>Disabled</Text>
                  ) : null}
                </View>
                {renderOptionsMenu(`dept:${d.id}`, "department", d, () => toggleDepartment(d))}
              </TouchableOpacity>
            ))
          )}
          </View>

          {/* Academic Levels */}
          <View
            style={{
              width: "100%",
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              padding: 24,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
              <Layers color={colors.primary} size={20} />
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.textPrimary, marginLeft: 8 }}>
                Academic Levels
              </Text>
            </View>

            <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 14, lineHeight: 18 }}>
              Configurable year levels and specialized programs (e.g. 1st-5th Year, IBED, Integrated Studies) shown in registration and onboarding.
            </Text>

            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              <TextInput
                style={{
                  flex: 1,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.inputBorder,
                  backgroundColor: colors.inputBg,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 13,
                  color: colors.textPrimary,
                }}
                placeholder="Level name (e.g. IBED)"
                placeholderTextColor={colors.textMuted}
                value={newLevel}
                onChangeText={setNewLevel}
              />
              <TouchableOpacity
                onPress={addAcademicLevel}
                disabled={busy}
                style={{
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  paddingHorizontal: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: busy ? 0.5 : 1,
                }}
              >
                <Plus color={colors.textOnPrimary} size={18} />
              </TouchableOpacity>
            </View>

            {academicLevels.length === 0 ? (
              <Text style={{ fontSize: 13, fontStyle: "italic", color: colors.textTertiary }}>
                No academic levels configured.
              </Text>
            ) : (
              academicLevels.map((l) => (
                <View
                  key={l.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    marginBottom: 6,
                    borderWidth: 1,
                    borderColor: colors.divider,
                    backgroundColor: colors.surfaceSunken,
                    opacity: l.is_active ? 1 : 0.55,
                    zIndex: openMenuKey === `level:${l.id}` ? 30 : 1,
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: colors.textPrimary }} numberOfLines={1}>
                      {l.name}
                    </Text>
                    {!l.is_active ? (
                      <Text style={{ fontSize: 11, fontWeight: "600", color: colors.textTertiary }}>Disabled</Text>
                    ) : null}
                  </View>
                  {renderOptionsMenu(`level:${l.id}`, "level", l, () => toggleAcademicLevel(l))}
                </View>
              ))
            )}
          </View>
        </View>

        {/* Courses of the selected department */}
        <View
          style={{
            flex: 1,
            minWidth: 420,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            padding: 24,
            minHeight: 400,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}>
            <GraduationCap color={colors.primary} size={20} />
            <Text style={{ fontSize: 16, fontWeight: "800", color: colors.textPrimary, marginLeft: 8 }}>
              {selected ? `Courses in ${selected.name}` : "Courses"}
            </Text>
          </View>

          {!selected ? (
            <Text style={{ fontSize: 13, fontStyle: "italic", color: colors.textTertiary }}>
              Select a department to manage its courses.
            </Text>
          ) : (
            <>
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
                <TextInput
                  style={{
                    flex: 1,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.inputBorder,
                    backgroundColor: colors.inputBg,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 13,
                    color: colors.textPrimary,
                  }}
                  placeholder="Course name (e.g. BS Information Technology)"
                  placeholderTextColor={colors.textMuted}
                  value={newCourse}
                  onChangeText={setNewCourse}
                />
                <TouchableOpacity
                  onPress={addCourse}
                  disabled={busy}
                  style={{
                    borderRadius: 12,
                    backgroundColor: colors.primary,
                    paddingHorizontal: 14,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  <Plus color={colors.textOnPrimary} size={18} />
                </TouchableOpacity>
              </View>

              {courses.length === 0 ? (
                <Text style={{ fontSize: 13, fontStyle: "italic", color: colors.textTertiary }}>
                  No courses yet.
                </Text>
              ) : (
                courses.map((c) => (
                  <View
                    key={c.id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      marginBottom: 6,
                      borderWidth: 1,
                      borderColor: colors.divider,
                      backgroundColor: colors.surfaceSunken,
                      opacity: c.is_active ? 1 : 0.55,
                      zIndex: openMenuKey === `course:${c.id}` ? 30 : 1,
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.textPrimary }} numberOfLines={1}>
                        {c.name}
                      </Text>
                      {!c.is_active ? (
                        <Text style={{ fontSize: 11, fontWeight: "600", color: colors.textTertiary }}>Disabled</Text>
                      ) : null}
                    </View>
                    {renderOptionsMenu(`course:${c.id}`, "course", c, () => toggleCourse(c))}
                  </View>
                ))
              )}
            </>
          )}
        </View>
      </View>

      <Modal
        visible={!!editingItem}
        onClose={() => setEditingItem(null)}
        maxWidth={420}
        accessibilityLabel="Edit catalog item"
      >
        <View style={{ padding: 24, gap: 16 }}>
          <Text style={{ fontSize: 17, fontWeight: "800", color: colors.textPrimary }}>
            {editingItem?.kind === "department"
              ? "Edit department"
              : editingItem?.kind === "level"
                ? "Edit academic level"
                : "Edit course"}
          </Text>
          <TextInput
            value={editingItem?.name ?? ""}
            onChangeText={(text) =>
              setEditingItem((prev) => (prev ? { ...prev, name: text } : null))
            }
            placeholder="Name"
            placeholderTextColor={colors.textMuted}
            autoFocus
            onSubmitEditing={saveEdit}
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: colors.inputBorder,
              backgroundColor: colors.inputBg,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 14,
              color: colors.textPrimary,
            }}
          />
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
            <Button label="Cancel" variant="secondary" onPress={() => setEditingItem(null)} />
            <Button label="Save" onPress={saveEdit} loading={busy} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

