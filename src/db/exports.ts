import { all } from "./client";

/** The CSV downloads mentors can take, each a fixed query over the statistics views. */
const EXPORT_QUERIES = {
  activities: "SELECT * FROM v_activity_summary ORDER BY activity_date",
  hour_entries: `SELECT e.id, e.activity_id, a.name AS activity, a.activity_date,
      COALESCE(s.name, e.submitted_name) AS student, ROUND(e.minutes / 60.0, 2) AS hours, e.status,
      (SELECT GROUP_CONCAT(t.program || ' ' || t.number, '; ')
         FROM hour_entry_teams h JOIN teams t ON t.id = h.team_id WHERE h.entry_id = e.id) AS teams
    FROM hour_entries e JOIN activities a ON a.id = e.activity_id
    LEFT JOIN students s ON s.id = e.student_id ORDER BY a.activity_date`,
  students: "SELECT * FROM v_hours_by_student ORDER BY hours DESC",
  teams: "SELECT * FROM v_team_stats ORDER BY hours DESC",
  months: "SELECT * FROM v_hours_by_month ORDER BY month",
  types: "SELECT * FROM v_hours_by_type ORDER BY hours DESC",
} as const;

export type ExportName = keyof typeof EXPORT_QUERIES;

export const isExportName = (name: string): name is ExportName =>
  Object.hasOwn(EXPORT_QUERIES, name);

export const runExport = (db: D1Database, name: ExportName): Promise<Record<string, unknown>[]> =>
  all<Record<string, unknown>>(db, EXPORT_QUERIES[name]);
