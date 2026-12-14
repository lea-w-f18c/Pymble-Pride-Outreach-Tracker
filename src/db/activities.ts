import type { Status } from "../shared/constants";
import { type Fields, deleteRow, first, insertRow, prepare, run, updateRow } from "./client";

export async function findActivityTypeId(db: D1Database, name: string): Promise<number | null> {
  const row = await first<{ id: number }>(db, "SELECT id FROM activity_types WHERE name = ?", name);
  return row?.id ?? null;
}

export const activityExists = async (db: D1Database, id: number): Promise<boolean> =>
  (await first(db, "SELECT id FROM activities WHERE id = ?", id)) !== null;

/** Activities students may still log hours against (anything not rejected). */
export const isOpenActivity = async (db: D1Database, id: number): Promise<boolean> =>
  (await first(db, "SELECT id FROM activities WHERE id = ? AND status != 'rejected'", id)) !== null;

export const createActivity = (db: D1Database, fields: Fields): Promise<number> =>
  insertRow(db, "activities", fields);

export const updateActivity = (db: D1Database, id: number, fields: Fields): Promise<void> =>
  updateRow(db, "activities", id, fields);

export const deleteActivity = (db: D1Database, id: number): Promise<void> =>
  deleteRow(db, "activities", id);

/** The JSON array of ids is expanded by SQLite, so any number of teams is one statement. */
const linkStatement = (
  db: D1Database,
  table: "activity_teams" | "activity_helped_teams",
  column: "team_id" | "helped_team_id",
  activityId: number,
  ids: number[],
) =>
  prepare(
    db,
    `INSERT INTO ${table}(activity_id, ${column}) SELECT ?, CAST(value AS INTEGER) FROM json_each(?)`,
    activityId,
    JSON.stringify(ids),
  );

/** Replaces the set of our teams an activity counts for. */
export async function setActivityTeams(
  db: D1Database,
  activityId: number,
  teamIds: number[],
): Promise<void> {
  await db.batch([
    prepare(db, "DELETE FROM activity_teams WHERE activity_id = ?", activityId),
    linkStatement(db, "activity_teams", "team_id", activityId, teamIds),
  ]);
}

/** Replaces the set of other teams an activity helped. */
export async function setActivityHelpedTeams(
  db: D1Database,
  activityId: number,
  helpedTeamIds: number[],
): Promise<void> {
  await db.batch([
    prepare(db, "DELETE FROM activity_helped_teams WHERE activity_id = ?", activityId),
    linkStatement(db, "activity_helped_teams", "helped_team_id", activityId, helpedTeamIds),
  ]);
}

export const reviewActivity = (
  db: D1Database,
  id: number,
  status: Status,
  comment: string,
): Promise<void> =>
  run(
    db,
    "UPDATE activities SET status = ?, mentor_comment = ?, reviewed_at = datetime('now') WHERE id = ?",
    status,
    comment,
    id,
  );
