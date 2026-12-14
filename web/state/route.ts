import { computed, signal } from "@preact/signals";
import { isStaff } from "./session";

export const STAFF_VIEWS = [
  "quick",
  "sessions",
  "claims",
  "projects",
  "students",
  "teams",
  "map",
  "cal",
  "work",
  "summary",
  "docs",
] as const;
export const STUDENT_VIEWS = ["claim", "mine", "docs"] as const;

export type ViewId = (typeof STAFF_VIEWS)[number] | (typeof STUDENT_VIEWS)[number] | "login";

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

const defaultView = computed<ViewId>(() => (isStaff.value ? "sessions" : "claim"));

/** The route to show: the requested one if this viewer may see it, otherwise their home view. */
export const route = computed<Route>(() => {
  const { view, params } = requested.value;
  const allowed: readonly string[] = isStaff.value ? STAFF_VIEWS : STUDENT_VIEWS;
  if (view === "login" || allowed.includes(view)) return { view, params };
  return { view: defaultView.value, params: [] };
});

export function navigate(view: ViewId, ...params: (string | number)[]): void {
  location.hash = `#/${[view, ...params.map(String)].join("/")}`;
}
