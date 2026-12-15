import { signal } from "@preact/signals";
import type { PublicActivity, Snapshot, Team } from "../../src/shared/types";
import { client } from "../lib/client";
import { isSignedIn } from "./session";

/** Everything the signed-in team sees, loaded in one request. */
export const snapshot = signal<Snapshot | null>(null);
/** The lists behind the hour-claim form. */
export const publicActivities = signal<PublicActivity[]>([]);
export const publicTeams = signal<Team[]>([]);
/** True when the server can draw map tiles. The key itself stays on the server. */
export const mapEnabled = signal(false);

const stillSignedIn = (): boolean => isSignedIn.value;

/** Drops everything held in memory, so nothing outlives a sign-out. */
export function clearData(): void {
  snapshot.value = null;
  publicActivities.value = [];
  publicTeams.value = [];
  mapEnabled.value = false;
}

/** Loads what a signed-in person sees. A guest has nothing to load, because every API call needs a sign-in. */
export async function reloadData(): Promise<void> {
  if (!isSignedIn.value) {
    clearData();
    return;
  }
  const [data, activities, teams, config] = await Promise.all([
    client.snapshot(),
    client.publicActivities(),
    client.publicTeams(),
    client.config().catch(() => ({ map_enabled: false })),
  ]);
  // Check again: the person may have signed out while these were loading.
  if (!stillSignedIn()) return;
  snapshot.value = data;
  publicActivities.value = activities;
  publicTeams.value = teams;
  mapEnabled.value = config.map_enabled;
}
