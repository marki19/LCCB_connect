import { apiJson } from "./api";
import type { Department, Course } from "../types";

/**
 * Catalog helpers (Messaging_plan.md §3).
 *
 * Departments and courses are admin-managed RUNTIME DATA — fetched live, never
 * hardcoded. These hit the /public/* routes so they also work before login (the
 * registration form runs pre-auth), and they return active entries only.
 */

export interface AcademicLevel {
  id: string;
  name: string;
  code?: string | null;
  sort_order?: number;
  active?: boolean;
}

export async function fetchDepartments(): Promise<Department[]> {
  const data = await apiJson<Department[]>("/public/departments");
  return Array.isArray(data) ? data : [];
}

export async function fetchCourses(departmentId: string): Promise<Course[]> {
  if (!departmentId || typeof departmentId !== "string" || !departmentId.trim()) {
    return [];
  }
  const data = await apiJson<Course[]>(`/public/departments/${encodeURIComponent(departmentId.trim())}/courses`);
  return Array.isArray(data) ? data : [];
}

export async function fetchAcademicLevels(): Promise<AcademicLevel[]> {
  const data = await apiJson<AcademicLevel[]>("/public/academic-levels");
  return Array.isArray(data) ? data : [];
}
