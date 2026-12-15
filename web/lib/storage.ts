/** Browser storage that never throws (private browsing and blocked storage just act empty). */
function safeStorage(pick: () => Storage) {
  return {
    get(key: string): string | null {
      try {
        return pick().getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      try {
        pick().setItem(key, value);
      } catch {
        /* storage unavailable: carry on without remembering */
      }
    },
    remove(key: string): void {
      try {
        pick().removeItem(key);
      } catch {
        /* storage unavailable */
      }
    },
  };
}

/** Survives closing the browser: theme, layout and this device's own hour claims. */
export const local = safeStorage(() => localStorage);
/** Cleared when the tab closes: the sign-in token. */
export const session = safeStorage(() => sessionStorage);

export const STORAGE_KEYS = {
  theme: "outreach-theme",
  mini: "outreach-mini",
  claims: "outreach-mine",
  token: "outreach-token",
  role: "outreach-role",
  username: "outreach-username",
  adminLevel: "outreach-admin-level",
  studentId: "outreach-student-id",
} as const;
