import type { Status } from "../shared/constants";
import type { OwnEntry } from "../shared/types";
import { all, deleteRow, first, prepare, run } from "./client";

interface EntryDraft {
  activityId: number;
  minutes: number;
  note: string;
  teamIds: number[];
}

export interface StoredEntry {
  id: number;
  student_id: number | null;
  submitted_name: string;
  edit_key_hash: string | null;
}

export const findEntry = (db: D1Database, id: number): Promise<StoredEntry | null> =>
  first<StoredEntry>(
    db,
    "SELECT id, student_id, submitted_name, edit_key_hash FROM hour_entries WHERE id = ?",
    id,
  );

/**
 * Creates a pending claim and its team links in one atomic batch. The entry is found again by its
 * (unique, random) edit key hash, so no second round trip is needed to learn its id.
 */
export async function createEntry(
  db: D1Database,
  draft: EntryDraft & { studentId: number; submittedName: string; editKeyHash: string },
): Promise<number> {
  const [created] = await db.batch([
    prepare(
      db,
      "INSERT INTO hour_entries(activity_id, student_id, submitted_name, minutes, note, edit_key_hash) VALUES (?,?,?,?,?,?)",
      draft.activityId,
      draft.studentId,
      draft.submittedName,
      draft.minutes,
      draft.note,
      draft.editKeyHash,
    ),
    prepare(
      db,
      `INSERT INTO hour_entry_teams(entry_id, team_id)
       SELECT (SELECT id FROM hour_entries WHERE edit_key_hash = ?), CAST(value AS INTEGER) FROM json_each(?)`,
      draft.editKeyHash,
      JSON.stringify(draft.teamIds),
    ),
  ]);
  return created?.meta.last_row_id ?? 0;
}

/** A student edit puts the claim back to pending so a mentor re-checks it. */
export async function updateOwnEntry(db: D1Database, id: number, draft: EntryDraft): Promise<void> {
  await db.batch([
    prepare(
      db,
      "UPDATE hour_entries SET activity_id = ?, minutes = ?, note = ?, status = 'pending', reviewed_at = NULL WHERE id = ?",
      draft.activityId,
      draft.minutes,
      draft.note,
      id,
    ),
    prepare(db, "DELETE FROM hour_entry_teams WHERE entry_id = ?", id),
    prepare(
      db,
      "INSERT INTO hour_entry_teams(entry_id, team_id) SELECT ?, CAST(value AS INTEGER) FROM json_each(?)",
      id,
      JSON.stringify(draft.teamIds),
    ),
  ]);
}

export const deleteEntry = (db: D1Database, id: number): Promise<void> =>
  deleteRow(db, "hour_entries", id);

export const reviewEntry = (
  db: D1Database,
  id: number,
  status: Status,
  studentId: number | null,
): Promise<void> =>
  run(
    db,
    "UPDATE hour_entries SET status = ?, student_id = ?, reviewed_at = datetime('now') WHERE id = ?",
    status,
    studentId,
    id,
  );

/** A student's own claim, as shown on their "My hours" screen. */
export async function ownEntryView(db: D1Database, id: number): Promise<OwnEntry | null> {
  const entry = await first<Omit<OwnEntry, "team_ids">>(
    db,
    `SELECT e.id, e.activity_id, a.name AS activity_name, a.activity_date, e.minutes, e.note, e.status
     FROM hour_entries e JOIN activities a ON a.id = e.activity_id WHERE e.id = ?`,
    id,
  );
  if (!entry) return null;
  const teams = await all<{ team_id: number }>(
    db,
    "SELECT team_id FROM hour_entry_teams WHERE entry_id = ?",
    id,
  );
  return { ...entry, team_ids: teams.map((t) => t.team_id) };
}
