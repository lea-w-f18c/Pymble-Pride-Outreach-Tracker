import type { ProjectGroup } from "../shared/types";
import { all, deleteRow, first, insert, run } from "./client";

export const listGroups = async (db: D1Database): Promise<ProjectGroup[]> => {
  const rows = await all<{ id: number; name: string; pinned: number }>(
    db,
    "SELECT id, name, pinned FROM activity_groups ORDER BY pinned DESC, name_key",
  );
  return rows.map((r) => ({ ...r, pinned: r.pinned === 1 }));
};

/** Throws a unique-constraint error if a group with the same name (any case) exists. */
export const createGroup = (db: D1Database, name: string): Promise<number> =>
  insert(db, "INSERT INTO activity_groups(name, name_key) VALUES (?,?)", name, name.toLowerCase());

export const groupExists = async (db: D1Database, id: number): Promise<boolean> =>
  (await first(db, "SELECT id FROM activity_groups WHERE id = ?", id)) !== null;

export const setGroupPinned = (db: D1Database, id: number, pinned: boolean): Promise<void> =>
  run(db, "UPDATE activity_groups SET pinned = ? WHERE id = ?", pinned ? 1 : 0, id);

/** The sessions in a deleted group stay; they just stop being grouped. */
export const deleteGroup = (db: D1Database, id: number): Promise<void> =>
  deleteRow(db, "activity_groups", id);

/** Moves a session in or out of a group and pins it, without sending it back for review. */
export async function organiseActivity(
  db: D1Database,
  id: number,
  change: { groupId?: number | null; pinned?: boolean },
): Promise<void> {
  if (change.groupId !== undefined) {
    await run(db, "UPDATE activities SET group_id = ? WHERE id = ?", change.groupId, id);
  }
  if (change.pinned !== undefined) {
    await run(db, "UPDATE activities SET pinned = ? WHERE id = ?", change.pinned ? 1 : 0, id);
  }
}
