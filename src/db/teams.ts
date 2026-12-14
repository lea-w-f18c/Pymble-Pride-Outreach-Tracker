import type { Program } from "../shared/constants";
import type { Team } from "../shared/types";
import { all, deleteRow, first, insert, placeholders } from "./client";

export const listActiveTeams = (db: D1Database): Promise<Team[]> =>
  all<Team>(
    db,
    "SELECT id, program, number, name FROM teams WHERE active = 1 ORDER BY program, number",
  );

/** How many of the given ids exist in the table. Used to reject unknown team ids up front. */
export async function countExisting(
  db: D1Database,
  table: "teams" | "helped_teams",
  ids: number[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const row = await first<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n FROM ${table} WHERE id IN (${placeholders(ids.length)})`,
    ...ids,
  );
  return row?.n ?? 0;
}

export const createTeam = (
  db: D1Database,
  team: { program: Program; number: string; name: string },
): Promise<number> =>
  insert(
    db,
    "INSERT INTO teams(program, number, name) VALUES (?,?,?)",
    team.program,
    team.number,
    team.name,
  );

export const deleteTeam = (db: D1Database, id: number): Promise<void> => deleteRow(db, "teams", id);
