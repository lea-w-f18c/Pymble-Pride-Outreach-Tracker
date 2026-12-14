import type { Activity, Snapshot } from "../../src/shared/types";

export interface StudentTotal {
  minutes: number;
  entries: number;
}

/** Approved minutes and entry counts per student, from approved sessions only. */
export function studentTotals(activities: readonly Activity[]): Map<number, StudentTotal> {
  const totals = new Map<number, StudentTotal>();
  for (const activity of activities) {
    if (activity.status !== "approved") continue;
    for (const entry of activity.entries) {
      if (entry.status !== "approved" || entry.student_id === null) continue;
      const total = totals.get(entry.student_id) ?? { minutes: 0, entries: 0 };
      total.minutes += entry.minutes;
      total.entries += 1;
      totals.set(entry.student_id, total);
    }
  }
  return totals;
}

export interface TeamSession {
  activity: Activity;
  /** Approved minutes in this session that count for the team. */
  minutes: number;
}

/** The approved sessions behind a team's ranking, with the hours that count for that team. */
export function sessionsForTeam(activities: readonly Activity[], teamId: number): TeamSession[] {
  return activities
    .filter((a) => a.status === "approved" && a.team_ids.includes(teamId))
    .map((activity) => ({
      activity,
      minutes: activity.entries
        .filter((e) => e.status === "approved" && e.team_ids.includes(teamId))
        .reduce((sum, e) => sum + e.minutes, 0),
    }));
}

/** Approved minutes per person for one session, keyed by the name shown. */
export function minutesByStudent(activity: Activity): [string, number][] {
  const totals = new Map<string, number>();
  for (const entry of activity.entries) {
    if (entry.status !== "approved") continue;
    const name = entry.student_name ?? entry.submitted_name;
    totals.set(name, (totals.get(name) ?? 0) + entry.minutes);
  }
  return [...totals];
}

export const pendingClaimCount = (snapshot: Snapshot | null): number =>
  snapshot?.activities.reduce((sum, a) => sum + a.pending_entries, 0) ?? 0;

/** Every text a mentor might search a session by: its fields, student names and evidence titles. */
export function activitySearchText(activity: Activity): string {
  const names = activity.entries.map((e) => e.student_name ?? e.submitted_name);
  const titles = activity.evidence.map((v) => v.title);
  return [activity.name, activity.type, activity.date, ...names, ...titles].join(" ").toLowerCase();
}
