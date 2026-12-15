import { signal } from "@preact/signals";
import type { PublicActivity, PublicStudent, Snapshot, Team } from "../../src/shared/types";
import { client } from "../lib/client";
import { isSignedIn, isStudent } from "./session";

/** Everything the signed-in team sees (students never load it), loaded in one request. */
export const snapshot = signal<Snapshot | null>(null);
/** The lists behind the hour-claim form. */
export const publicActivities = signal<PublicActivity[]>([]);
export const publicTeams = signal<Team[]>([]);
/** Registered members, for the name picker. */
export const publicStudents = signal<PublicStudent[]>([]);
/** True when the server can draw map tiles. The key itself stays on the server. */
export const mapEnabled = signal(false);

const stillSignedIn = (): boolean => isSignedIn.value;

/** Drops everything held in memory, so nothing outlives a sign-out. */
export function clearData(): void {
  snapshot.value = null;
  publicActivities.value = [];
  publicTeams.value = [];
  publicStudents.value = [];
  mapEnabled.value = false;
}

/** Loads what a signed-in person sees. A guest has nothing to load, because every API call needs a sign-in. */
export async function reloadData(): Promise<void> {
  if (!isSignedIn.value) {
    clearData();
    return;
  }
  const [data, activities, teams, students, config] = await Promise.all([
    // A student sign-in may only use the hour-claim routes.
    isStudent.value ? null : client.snapshot(),
    client.publicActivities(),
    client.publicTeams(),
    client.publicStudents(),
    isStudent.value
      ? { map_enabled: false }
      : client.config().catch(() => ({ map_enabled: false })),
  ]);
  // Check again: the person may have signed out while these were loading.
  if (!stillSignedIn()) return;
  snapshot.value = data;
  publicActivities.value = activities;
  publicTeams.value = teams;
  publicStudents.value = students;
  mapEnabled.value = config.map_enabled;
}
