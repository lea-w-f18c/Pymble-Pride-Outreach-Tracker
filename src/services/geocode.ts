import { z } from "zod";
import type { Bindings } from "../env";

export interface Coordinates {
  lat: number;
  lng: number;
}

const searchResponse = z.array(z.object({ lat: z.coerce.number(), lon: z.coerce.number() })).min(1);

/** Looks a place name up on LocationIQ. Returns null if maps are off, nothing matched, or it failed. */
export async function geocode(env: Bindings, place: string): Promise<Coordinates | null> {
  // One LocationIQ key can do both jobs, so the map key is used if there is no separate one.
  const key = env.LOCATIONIQ_KEY || env.LOCATIONIQ_MAP_KEY;
  if (!key || !place) return null;
  const url = new URL(`https://${env.LOCATIONIQ_REGION ?? "us1"}.locationiq.com/v1/search`);
  url.search = new URLSearchParams({
    key,
    q: place,
    format: "json",
    limit: "1",
  }).toString();
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const parsed = searchResponse.safeParse(await response.json());
    const top = parsed.success ? parsed.data[0] : undefined;
    return top ? { lat: top.lat, lng: top.lon } : null;
  } catch {
    return null;
  }
}
