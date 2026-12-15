import type { z } from "zod";
import { definedFields, isUniqueViolation } from "../db/client";
import {
  createHelpedTeam,
  findHelpedTeam,
  updateHelpedTeam,
  type StoredHelpedTeam,
} from "../db/helpedTeams";
import type { Bindings } from "../env";
import { conflict, notFound } from "../errors";
import type { createHelpedTeamBody, updateHelpedTeamBody } from "../shared/schemas";
import { geocode } from "./geocode";

type CreateInput = z.output<typeof createHelpedTeamBody>;
type UpdateInput = z.output<typeof updateHelpedTeamBody>;

/** Coordinates for a place name, in the columns the table stores them in. */
async function locate(env: Bindings, place: string | null | undefined) {
  const found = place ? await geocode(env, place) : null;
  return {
    lat: found?.lat ?? null,
    lng: found?.lng ?? null,
    geocoded_at: found ? new Date().toISOString() : null,
  };
}

export async function addHelpedTeam(
  env: Bindings,
  input: CreateInput,
): Promise<{ id: number; geocoded: boolean }> {
  const location = input.location_text ?? "";
  const where = await locate(env, location);
  try {
    const id = await createHelpedTeam(env.DB, {
      program: input.program,
      number: input.number,
      name: input.name,
      location_text: location,
      ...where,
      contact_email: input.contact_email ?? "",
      notes: input.notes ?? "",
    });
    return { id, geocoded: where.lat !== null };
  } catch (error) {
    if (isUniqueViolation(error)) return conflict("That team is already listed");
    throw error;
  }
}

/** Looks the place up again when the text changed, or if it has never been found. */
export async function editHelpedTeam(env: Bindings, id: number, input: UpdateInput): Promise<void> {
  const current: StoredHelpedTeam | null = await findHelpedTeam(env.DB, id);
  if (!current) return notFound();

  const location = input.location_text ?? current.location_text;
  const where =
    location === current.location_text && current.lat !== null
      ? { lat: current.lat, lng: current.lng, geocoded_at: current.geocoded_at }
      : await locate(env, location);

  try {
    await updateHelpedTeam(
      env.DB,
      id,
      definedFields({
        program: input.program,
        number: input.number,
        name: input.name,
        location_text: location,
        ...where,
        contact_email: input.contact_email,
        notes: input.notes,
      }),
    );
  } catch (error) {
    if (isUniqueViolation(error)) return conflict("That team is already listed");
    throw error;
  }
}
