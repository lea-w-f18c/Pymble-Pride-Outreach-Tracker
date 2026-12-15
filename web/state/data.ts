import { signal } from "@preact/signals";
import type { PublicActivity, Snapshot, Team } from "../../src/shared/types";
import { client } from "../lib/client";
import { isStaff } from "./session";

/** Everything the signed-in team sees, loaded in one request. */
export const snapshot = signal<Snapshot | null>(null);
/** What students see before signing in. */
export const publicActivities = signal<PublicActivity[]>([]);
export const publicTeams = signal<Team[]>([]);
/** True when the server can draw map tiles. The key itself stays on the server. */
export const mapEnabled = signal(false);

/** Refreshes whichever data the current viewer is allowed to see. */
export async function reloadData(): Promise<void> {
  if (isStaff.value) {
    snapshot.value = await client.snapshot();
  } else {
    snapshot.value = null;
    const [activities, teams] = await Promise.all([
      client.publicActivities(),
      client.publicTeams(),
    ]);
    publicActivities.value = activities;
    publicTeams.value = teams;
  }
  mapEnabled.value = await client.config().then(
    (config) => config.map_enabled,
    () => false,
  );
}
