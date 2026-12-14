import { signal } from "@preact/signals";

export interface Toast {
  text: string;
  bad: boolean;
}

export const toast = signal<Toast | null>(null);

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shows a short message at the bottom of the screen for a few seconds. */
export function flash(text: string, bad = false): void {
  toast.value = { text, bad };
  clearTimeout(timer);
  timer = setTimeout(() => {
    toast.value = null;
  }, 4500);
}
