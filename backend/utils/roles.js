/**
 * Role normalization utility - no dependencies to avoid circular imports.
 */

/**
 * Normalizes a role string to lowercase alphanumeric (stripping underscores/dashes)
 * so "superAdmin", "superadmin", "department_admin", "departmentAdmin" match consistently.
 */
function normalizeRole(role) {
  if (!role || typeof role !== "string") return "";
  return role.toLowerCase().replace(/[-_]/g, "");
}

const ROLES = {
  SUPER_ADMIN: "superadmin",
  ADMIN: "admin",
  DEPARTMENT_ADMIN: "departmentAdmin",
  FACULTY: "faculty",
  STUDENT: "student",
  ALUMNI: "alumni",
  USER: "user",
  GUEST: "guest",
};

const ADMIN_ROLES = ["admin", "superadmin", "superAdmin"];
const DEPARTMENT_ADMIN_ROLES = [
  "departmentAdmin",
  "department_admin",
  "admin",
  "superadmin",
  "superAdmin",
];
const FACULTY_ROLES = [
  "faculty",
  "departmentAdmin",
  "department_admin",
  "admin",
  "superadmin",
  "superAdmin",
];
const ALL_ROLES = [
  "guest",
  "user",
  "student",
  "alumni",
  "faculty",
  "departmentAdmin",
  "department_admin",
  "admin",
  "superadmin",
  "superAdmin",
];

/**
 * The roles a brand-new account may choose during onboarding, in the order the
 * picker shows them. `admin` and `superadmin` are absent on purpose: they are
 * never self-selectable, and are only granted directly via Supabase / DB.
 *
 * `alumni` is selectable because a graduate signs up with a personal mailbox and
 * verifies against their last student record rather than a school address.
 */
const SELECTABLE_ROLES = ["student", "alumni", "faculty", "departmentAdmin"];
const DECLARATION_ROLES = ["guest"];

module.exports = {
  normalizeRole,
  ROLES,
  ADMIN_ROLES,
  DEPARTMENT_ADMIN_ROLES,
  FACULTY_ROLES,
  ALL_ROLES,
  SELECTABLE_ROLES,
  DECLARATION_ROLES,
};