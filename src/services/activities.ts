import type { z } from "zod";
import {
  createActivity,
  findActivityTypeId,
  setActivityHelpedTeams,
  setActivityTeams,
  updateActivity,
} from "../db/activities";
import { definedFields } from "../db/client";
import { badRequest } from "../errors";
import type { createActivityBody, updateActivityBody } from "../shared/schemas";
import { assertTeamsExist } from "./teams";

type CreateInput = z.output<typeof createActivityBody>;
type UpdateInput = z.output<typeof updateActivityBody>;

async function typeIdFor(db: D1Database, name: string): Promise<number> {
  const id = await findActivityTypeId(db, name);
  return id ?? badRequest("Choose a valid activity type");
}

export async function createActivityFromInput(db: D1Database, input: CreateInput): Promise<number> {
  const teamIds = input.team_ids ?? [];
  const helpedIds = input.helped_team_ids ?? [];
  await assertTeamsExist(db, "teams", teamIds);
  await assertTeamsExist(db, "helped_teams", helpedIds);

  const id = await createActivity(
    db,
    definedFields({
      name: input.name,
      type_id: await typeIdFor(db, input.type),
      activity_date: input.date,
      people_reached: input.people_reached ?? 0,
      other_teams_helped: input.other_teams_helped ?? 0,
      location_text: input.location_text,
    }),
  );
  await setActivityTeams(db, id, teamIds);
  await setActivityHelpedTeams(db, id, helpedIds);
  return id;
}

/** Only the fields that were sent change; team lists are replaced only when they were sent. */
export async function updateActivityFromInput(
  db: D1Database,
  id: number,
  input: UpdateInput,
): Promise<void> {
  if (input.team_ids) await assertTeamsExist(db, "teams", input.team_ids);
  if (input.helped_team_ids) await assertTeamsExist(db, "helped_teams", input.helped_team_ids);

  await updateActivity(
    db,
    id,
    definedFields({
      name: input.name,
      type_id: input.type === undefined ? undefined : await typeIdFor(db, input.type),
      activity_date: input.date,
      people_reached: input.people_reached,
      other_teams_helped: input.other_teams_helped,
      location_text: input.location_text,
    }),
  );
  if (input.team_ids) await setActivityTeams(db, id, input.team_ids);
  if (input.helped_team_ids) await setActivityHelpedTeams(db, id, input.helped_team_ids);
}
