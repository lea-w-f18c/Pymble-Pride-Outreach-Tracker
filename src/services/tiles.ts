import type { Bindings } from "../env";

/** Highest zoom the map offers; also keeps requests inside LocationIQ's tile pyramid. */
export const MAX_TILE_ZOOM = 18;

export interface TileAddress {
  z: number;
  x: number;
  y: number;
}

/** Parses `/tiles/:z/:x/:y` path parts. Returns null for anything that is not a real tile. */
export function parseTile(z: string, x: string, y: string): TileAddress | null {
  const parts = [z, x, y].map((part) => (/^\d{1,8}$/.test(part) ? Number(part) : NaN));
  const [zoom, col, row] = parts;
  if (zoom === undefined || col === undefined || row === undefined) return null;
  if (!Number.isInteger(zoom) || zoom > MAX_TILE_ZOOM) return null;
  const size = 2 ** zoom;
  if (!Number.isInteger(col) || !Number.isInteger(row) || col >= size || row >= size) return null;
  return { z: zoom, x: col, y: row };
}

/** One key serves both lookups and tiles now that neither reaches the browser. */
const tileKey = (env: Bindings): string | undefined => env.LOCATIONIQ_MAP_KEY || env.LOCATIONIQ_KEY;

export const mapEnabled = (env: Bindings): boolean => Boolean(tileKey(env));

export type TileResult =
  { ok: true; image: ArrayBuffer } | { ok: false; status: 404 | 502 | 503; message: string };

/** Fetches a map tile from LocationIQ with the secret key. The key never leaves the Worker. */
export async function fetchTile(env: Bindings, tile: TileAddress): Promise<TileResult> {
  const key = tileKey(env);
  if (!key) return { ok: false, status: 503, message: "The map is not set up" };

  const url = new URL(
    `https://a-tiles.locationiq.com/v2/obk/r/${String(tile.z)}/${String(tile.x)}/${String(tile.y)}.png`,
  );
  url.searchParams.set("key", key);
  try {
    const response = await fetch(url);
    if (response.status === 404) return { ok: false, status: 404, message: "No such tile" };
    if (!response.ok) return { ok: false, status: 502, message: "The map service refused" };
    return { ok: true, image: await response.arrayBuffer() };
  } catch {
    return { ok: false, status: 502, message: "Cannot reach the map service" };
  }
}
