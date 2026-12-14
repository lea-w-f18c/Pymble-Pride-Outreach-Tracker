import type { Team } from "../../src/shared/types";

const LOCALE = "en-AU";

/** Minutes as hours to two decimals, e.g. 90 -> "1.5". */
export const formatHours = (minutes: number): string =>
  (Math.round((minutes / 60) * 100) / 100).toLocaleString(LOCALE);

export const formatNumber = (n: number | null | undefined): string =>
  (n ?? 0).toLocaleString(LOCALE);

export const formatKilobytes = (bytes: number): string =>
  `${String(Math.max(1, Math.round(bytes / 1024)))} KB`;

const pad = (n: number): string => String(n).padStart(2, "0");

/** A calendar date as 2026-12-14. `month` is 0-based, like Date. */
export const isoDate = (year: number, month: number, day: number): string =>
  `${String(year)}-${pad(month + 1)}-${pad(day)}`;

/** Today in the user's own timezone (not UTC, which can be a day behind in Australia). */
export function today(now = new Date()): string {
  return isoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/** "FRC 6510", or "?" for a team that no longer exists. */
export function teamLabel(teams: readonly Team[], id: number): string {
  const team = teams.find((t) => t.id === id);
  return team ? `${team.program} ${team.number}` : "?";
}

export const teamLabels = (teams: readonly Team[], ids: readonly number[]): string =>
  ids.map((id) => teamLabel(teams, id)).join(", ");

/** "FRC #6510 Pymble Pride", used on checkboxes and lists. */
export const teamFullName = (team: Pick<Team, "program" | "number" | "name">): string =>
  `${team.program} #${team.number} ${team.name}`;

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}
