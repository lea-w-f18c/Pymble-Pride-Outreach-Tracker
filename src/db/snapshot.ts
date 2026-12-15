import type { Role } from "../shared/constants";
import type {
  Activity,
  CalendarEvent,
  EvidenceItem,
  HelpedTeam,
  HourEntry,
  PrintJob,
  Snapshot,
  Student,
  Task,
  Team,
} from "../shared/types";
import { all } from "./client";
import { listGroups } from "./groups";

type ActivityRow = Omit<
  Activity,
  | "team_ids"
  | "helped_team_ids"
  | "entries"
  | "approved_minutes"
  | "pending_entries"
  | "evidence"
  | "pinned"
> & { pinned: number };
type EntryRow = Omit<HourEntry, "team_ids">;

/** Groups `values` by `key`, so each parent row can pick up its children without N+1 queries. */
function groupBy<T, V>(rows: T[], key: (row: T) => number, value: (row: T) => V): Map<number, V[]> {
  const groups = new Map<number, V[]>();
  for (const row of rows) {
    const k = key(row);
    const list = groups.get(k);
    if (list) list.push(value(row));
    else groups.set(k, [value(row)]);
  }
  return groups;
}

/** Everything a signed-in user needs to render the app, in one round trip. */
export async function loadSnapshot(db: D1Database, role: Role): Promise<Snapshot> {
  const [
    teams,
    students,
    activities,
    activityTeams,
    activityHelped,
    entries,
    entryTeams,
    helpedTeams,
    evidence,
    calendar,
    tasks,
    prints,
    groups,
  ] = await Promise.all([
    all<Team>(
      db,
      "SELECT id, program, number, name FROM teams WHERE active = 1 ORDER BY program, number",
    ),
    all<Student>(db, "SELECT id, name FROM students WHERE active = 1 ORDER BY name"),
    all<ActivityRow>(
      db,
      `SELECT a.id, a.name, t.name AS type, a.activity_date AS date, a.people_reached, a.other_teams_helped,
              a.location_text, a.status, a.mentor_comment AS comment, a.group_id, a.pinned, a.description
       FROM activities a JOIN activity_types t ON t.id = a.type_id ORDER BY a.activity_date DESC, a.id DESC`,
    ),
    all<{ activity_id: number; team_id: number }>(
      db,
      "SELECT activity_id, team_id FROM activity_teams",
    ),
    all<{ activity_id: number; helped_team_id: number }>(
      db,
      "SELECT activity_id, helped_team_id FROM activity_helped_teams",
    ),
    all<EntryRow>(
      db,
      `SELECT e.id, e.activity_id, e.student_id, s.name AS student_name, e.submitted_name, e.minutes,
              e.note, e.status, e.submitted_at
       FROM hour_entries e LEFT JOIN students s ON s.id = e.student_id ORDER BY e.id`,
    ),
    all<{ entry_id: number; team_id: number }>(
      db,
      "SELECT entry_id, team_id FROM hour_entry_teams",
    ),
    all<HelpedTeam>(
      db,
      `SELECT id, program, number, name, location_text, lat, lng, contact_email, notes
       FROM helped_teams ORDER BY program, number`,
    ),
    all<EvidenceItem>(
      db,
      "SELECT id, activity_id, kind, title, filename, mime, size_bytes, created_at FROM evidence ORDER BY id",
    ),
    all<CalendarEvent>(
      db,
      "SELECT id, title, event_date, place, notes FROM calendar_events ORDER BY event_date, id",
    ),
    all<Task>(
      db,
      "SELECT id, title, owner_name, due_date, status FROM tasks ORDER BY (status = 'Done'), due_date IS NULL, due_date, id",
    ),
    all<PrintJob>(
      db,
      "SELECT id, part, material, grams, status FROM print_jobs ORDER BY (status = 'Done'), id",
    ),
    listGroups(db),
  ]);

  const teamsByActivity = groupBy(
    activityTeams,
    (r) => r.activity_id,
    (r) => r.team_id,
  );
  const helpedByActivity = groupBy(
    activityHelped,
    (r) => r.activity_id,
    (r) => r.helped_team_id,
  );
  const teamsByEntry = groupBy(
    entryTeams,
    (r) => r.entry_id,
    (r) => r.team_id,
  );
  const entriesByActivity = groupBy(
    entries,
    (r) => r.activity_id,
    (r): HourEntry => ({ ...r, team_ids: teamsByEntry.get(r.id) ?? [] }),
  );
  const evidenceByActivity = groupBy(
    evidence,
    (r) => r.activity_id,
    (r) => r,
  );

  return {
    role,
    teams,
    students,
    helped_teams: helpedTeams,
    groups,
    activities: activities.map((a): Activity => {
      const own = entriesByActivity.get(a.id) ?? [];
      return {
        ...a,
        pinned: a.pinned === 1,
        team_ids: teamsByActivity.get(a.id) ?? [],
        helped_team_ids: helpedByActivity.get(a.id) ?? [],
        entries: own,
        approved_minutes: own
          .filter((e) => e.status === "approved")
          .reduce((sum, e) => sum + e.minutes, 0),
        pending_entries: own.filter((e) => e.status === "pending").length,
        evidence: evidenceByActivity.get(a.id) ?? [],
      };
    }),
    calendar,
    tasks,
    prints,
  };
}
