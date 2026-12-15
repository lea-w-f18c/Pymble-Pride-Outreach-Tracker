import { computed, signal } from "@preact/signals";
import { isAdmin, isSignedIn, isStudent } from "./session";

/** Every screen behind the sign-in. */
export const VIEWS = [
  "quick",
  "sessions",
  "claims",
  "claim",
  "mine",
  "projects",
  "students",
  "teams",
  "map",
  "cal",
  "work",
  "summary",
  "accounts",
  "account",
  "docs",
] as const;

export type ViewId = (typeof VIEWS)[number] | "login";

/** The student portal: logging hours and looking after them. The first is its home screen. */
export const STUDENT_VIEWS: readonly string[] = ["claim", "mine", "account"];

/** Screens only admins see (the server refuses the data to anyone else anyway). */
export const ADMIN_VIEWS: readonly string[] = ["accounts"];

export interface Route {
  view: string;
  /** Anything after the view in the address, e.g. ["new"] for #/sessions/new. */
  params: string[];
}

export function parseHash(hash: string): Route {
  const [view = "", ...params] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  return { view, params };
}

const requested = signal<Route>(parseHash(location.hash));
window.addEventListener("hashchange", () => {
  requested.value = parseHash(location.hash);
});

/**
 * The route to show. Nobody who is signed out can reach any screen but the sign-in page, whatever
 * is in the address bar. Students get only the student portal. Once signed in, an unknown address (or
 * "#/login") goes to the home view.
 */
export const route = computed<Route>(() => {
  if (!isSignedIn.value) return { view: "login", params: [] };
  const { view, params } = requested.value;
  const known: readonly string[] = isStudent.value
    ? STUDENT_VIEWS
    : VIEWS.filter((v) => isAdmin.value || !ADMIN_VIEWS.includes(v));
  if (known.includes(view)) return { view, params };
  return { view: isStudent.value ? "claim" : "sessions", params: [] };
});

export function navigate(view: ViewId, ...params: (string | number)[]): void {
  location.hash = `#/${[view, ...params.map(String)].join("/")}`;
}
