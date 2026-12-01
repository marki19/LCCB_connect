/**
 * Canonical role vocabulary shared by the panel UI.
 *
 * The server remains the authorization source of truth. These helpers only
 * mirror its rank rules so controls can be disabled before a request is made.
 */
export type CanonicalRole =
  | "guest"
  | "user"
  | "student"
  | "alumni"
  | "faculty"
  | "departmentAdmin"
  | "admin"
  | "superadmin";

const RANK: Record<CanonicalRole, number> = {
  guest: 0,
  user: 0,
  student: 0,
  alumni: 0,
  faculty: 1,
  departmentAdmin: 2,
  admin: 3,
  superadmin: 4,
};

const CANONICAL: Record<string, CanonicalRole> = {
  guest: "guest",
  user: "user",
  student: "student",
  alumni: "alumni",
  faculty: "faculty",
  departmentadmin: "departmentAdmin",
  admin: "admin",
  superadmin: "superadmin",
};

export function normalizeRole(role?: string | null): string {
  return (role || "").toLowerCase().replace(/[-_]/g, "");
}

export function canonicalRole(role?: string | null): CanonicalRole | null {
  return CANONICAL[normalizeRole(role)] || null;
}

export function rankOf(role?: string | null): number {
  const canonical = canonicalRole(role);
  return canonical ? RANK[canonical] : -1;
}

export function isAdminRole(role?: string | null): boolean {
  return rankOf(role) >= RANK.admin;
}

export function isDepartmentAdminRole(role?: string | null): boolean {
  return rankOf(role) === RANK.departmentAdmin;
}

/** Any role with access to the moderation queue: departmentAdmin and above. */
export function isModeratorRole(role?: string | null): boolean {
  return rankOf(role) >= RANK.departmentAdmin;
}

export function isSuperAdminRole(role?: string | null): boolean {
  return rankOf(role) === RANK.superadmin;
}

/** Strictly lower rank only; self is handled separately by the caller. */
export function canManageRole(
  caller?: string | null,
  target?: string | null
): boolean {
  return isAdminRole(caller) && rankOf(caller) > rankOf(target);
}

/** Roles the caller may assign. The target-rank check still applies. */
export function grantableRoles(caller?: string | null): CanonicalRole[] {
  const rank = rankOf(caller);
  if (rank < RANK.admin) return [];
  return (Object.keys(RANK) as CanonicalRole[]).filter((role) => {
    // 'user' is only the internal pre-onboarding placeholder, never a grantable role.
    if (role === "user") return false;
    if (role === "admin" || role === "superadmin") return rank === RANK.superadmin;
    return RANK[role] < rank;
  });
}

export function isSuspendedProfile(profile?: {
  suspended_at?: string | null;
  suspended_until?: string | null;
} | null): boolean {
  if (!profile?.suspended_at) return false;
  if (!profile.suspended_until) return true;
  const until = new Date(profile.suspended_until).getTime();
  return Number.isFinite(until) && until > Date.now();
}

/**
 * Roles that can open the administration console at all. Department admins get
 * a scoped console (announcements and verification); campus admins see the
 * rest. Every page still re-checks permission on the server.
 */
export function canAccessAdminPanel(role?: string | null): boolean {
  return rankOf(role) >= RANK.departmentAdmin;
}

export const SCHOOL_EMAIL_DOMAINS = ["@lccbonline.edu.ph", "@lccb.edu.ph"];

export function isSchoolEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  return SCHOOL_EMAIL_DOMAINS.some((domain) => normalized.endsWith(domain));
}

/** Roles that can create and manage announcements (departmentAdmin and above). */
export function canManageAnnouncements(role?: string | null): boolean {
  return canAccessAdminPanel(role);
}
