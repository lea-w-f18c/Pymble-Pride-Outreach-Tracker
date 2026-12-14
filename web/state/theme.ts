import { effect, signal } from "@preact/signals";
import { local, STORAGE_KEYS } from "../lib/storage";

export type Theme = "light" | "dark" | "device";
export const THEMES: readonly Theme[] = ["light", "dark", "device"];

const savedTheme = (): Theme => {
  const value = local.get(STORAGE_KEYS.theme);
  return THEMES.find((t) => t === value) ?? "device";
};

export const theme = signal<Theme>(savedTheme());
/** The sidebar collapsed to icons. */
export const mini = signal<boolean>(Boolean(local.get(STORAGE_KEYS.mini)));
/** The sidebar opened over the page on small screens. */
export const menuOpen = signal(false);

export function setTheme(next: Theme): void {
  theme.value = next;
  local.set(STORAGE_KEYS.theme, next);
}

export function cycleTheme(): void {
  setTheme(THEMES[(THEMES.indexOf(theme.value) + 1) % THEMES.length] ?? "device");
}

export function toggleMini(): void {
  mini.value = !mini.value;
  local.set(STORAGE_KEYS.mini, mini.value ? "1" : "");
}

// The stylesheet reads these from the page itself, so mirror the signals onto it.
effect(() => {
  const root = document.documentElement;
  if (theme.value === "device") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme.value);
});
effect(() => {
  document.body.classList.toggle("mini", mini.value);
  document.body.classList.toggle("nav", menuOpen.value);
});
