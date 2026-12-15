import { computed, signal } from "@preact/signals";
import type { Role } from "../../src/shared/constants";
import { session as sessionStorage, STORAGE_KEYS } from "../lib/storage";

/** Who is using the app. A guest has not signed in, so has no token, no role and sees only the sign-in page. */
export type Viewer = Role | "guest";

function savedToken(): string | null {
  return sessionStorage.get(STORAGE_KEYS.token);
}

function savedViewer(): Viewer {
  if (!savedToken()) return "guest";
  const role = sessionStorage.get(STORAGE_KEYS.role);
  return role === "mentor" || role === "student" ? role : "impact";
}

export const token = signal<string | null>(savedToken());
export const viewer = signal<Viewer>(savedViewer());

export const isSignedIn = computed(() => viewer.value !== "guest");
export const isMentor = computed(() => viewer.value === "mentor");
export const isStudent = computed(() => viewer.value === "student");

export function rememberSignIn(nextToken: string, role: Role): void {
  sessionStorage.set(STORAGE_KEYS.token, nextToken);
  sessionStorage.set(STORAGE_KEYS.role, role);
  token.value = nextToken;
  viewer.value = role;
}

export function forgetSignIn(): void {
  sessionStorage.remove(STORAGE_KEYS.token);
  sessionStorage.remove(STORAGE_KEYS.role);
  token.value = null;
  viewer.value = "guest";
}
