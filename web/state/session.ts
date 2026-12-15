import { computed, signal } from "@preact/signals";
import type { Role } from "../../src/shared/constants";
import type { LoginResponse } from "../../src/shared/types";
import { session as sessionStorage, STORAGE_KEYS } from "../lib/storage";

/** Who is using the app. A guest has not signed in, so has no token and sees only the sign-in page. */
export type Viewer = Role | "guest";

export interface Me {
  username: string;
  /** 0 = none, 1 = admin, 2 = super admin. */
  adminLevel: number;
  studentId: number | null;
}

const GUEST: Me = { username: "", adminLevel: 0, studentId: null };

function savedToken(): string | null {
  return sessionStorage.get(STORAGE_KEYS.token);
}

function savedViewer(): Viewer {
  if (!savedToken()) return "guest";
  const role = sessionStorage.get(STORAGE_KEYS.role);
  return role === "mentor" || role === "student" ? role : "impact";
}

function savedMe(): Me {
  if (!savedToken()) return GUEST;
  const id = Number(sessionStorage.get(STORAGE_KEYS.studentId));
  return {
    username: sessionStorage.get(STORAGE_KEYS.username) ?? "",
    adminLevel: Number(sessionStorage.get(STORAGE_KEYS.adminLevel)) || 0,
    studentId: Number.isInteger(id) && id > 0 ? id : null,
  };
}

export const token = signal<string | null>(savedToken());
export const viewer = signal<Viewer>(savedViewer());
export const me = signal<Me>(savedMe());

export const isSignedIn = computed(() => viewer.value !== "guest");
export const isMentor = computed(() => viewer.value === "mentor");
export const isStudent = computed(() => viewer.value === "student");
export const isAdmin = computed(() => me.value.adminLevel >= 1);
export const isSuperAdmin = computed(() => me.value.adminLevel >= 2);

export function rememberSignIn(result: LoginResponse): void {
  sessionStorage.set(STORAGE_KEYS.token, result.token);
  sessionStorage.set(STORAGE_KEYS.role, result.role);
  sessionStorage.set(STORAGE_KEYS.username, result.username);
  sessionStorage.set(STORAGE_KEYS.adminLevel, String(result.admin_level));
  sessionStorage.set(STORAGE_KEYS.studentId, String(result.student_id ?? ""));
  token.value = result.token;
  viewer.value = result.role;
  me.value = {
    username: result.username,
    adminLevel: result.admin_level,
    studentId: result.student_id,
  };
}

export function forgetSignIn(): void {
  for (const key of [
    STORAGE_KEYS.token,
    STORAGE_KEYS.role,
    STORAGE_KEYS.username,
    STORAGE_KEYS.adminLevel,
    STORAGE_KEYS.studentId,
  ]) {
    sessionStorage.remove(key);
  }
  token.value = null;
  viewer.value = "guest";
  me.value = GUEST;
}
