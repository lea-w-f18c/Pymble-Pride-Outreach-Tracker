import { countExisting } from "../db/teams";
import { badRequest } from "../errors";

/** Rejects a request that names teams which do not exist, before anything is written. */
export async function assertTeamsExist(
  db: D1Database,
  table: "teams" | "helped_teams",
  ids: number[],
): Promise<void> {
  if (ids.length === 0) return;
  if ((await countExisting(db, table, ids)) !== ids.length) {
    badRequest(
      table === "teams"
        ? "One of the selected teams does not exist"
        : "One of the selected helped teams does not exist",
    );
  }
}
