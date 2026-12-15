import { Hono } from "hono";
import { z } from "zod";
import { isExportName, runExport } from "../db/exports";
import { loadSnapshot } from "../db/snapshot";
import { loadStats } from "../db/stats";
import type { AppEnv } from "../env";
import { notFound, unauthorized } from "../errors";
import { toCsv } from "../lib/csv";
import { requireRole } from "../middleware/auth";
import { geocode } from "../services/geocode";
import { fetchTile, mapEnabled, parseTile } from "../services/tiles";

const impact = requireRole("impact");
const mentor = requireRole("mentor");

/** Read-only endpoints: the app snapshot, statistics, CSV exports, place look-up and map config. */
export const reportRoutes = new Hono<AppEnv>()
  .get("/config", (c) => c.json({ map_enabled: mapEnabled(c.env) }))

  // Map tiles are fetched here with the secret key, so the key never reaches a browser.
  // Signed-in staff only, and cached at Cloudflare so repeat views cost no LocationIQ requests.
  .get("/tiles/:z/:x/:y", impact, async (c) => {
    const tile = parseTile(c.req.param("z"), c.req.param("x"), c.req.param("y"));
    if (!tile) return notFound("No such tile");

    // The cache key is the tile address alone, never the key or the caller's token.
    const cacheKey = new Request(
      `https://tiles.invalid/${String(tile.z)}/${String(tile.x)}/${String(tile.y)}`,
    );
    // Browsers get "private"; Cloudflare's cache ignores private responses, so it stores its own copy.
    const toBrowser = (image: BodyInit) =>
      new Response(image, {
        headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400" },
      });

    const cached = await caches.default.match(cacheKey);
    if (cached) return toBrowser(await cached.arrayBuffer());

    const result = await fetchTile(c.env, tile);
    if (!result.ok) return c.json({ error: result.message }, result.status);

    const forCache = new Response(result.image, {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
    });
    c.executionCtx.waitUntil(caches.default.put(cacheKey, forCache));
    return toBrowser(result.image);
  })

  .get("/data", impact, async (c) => {
    const role = c.get("role") ?? unauthorized();
    return c.json(await loadSnapshot(c.env.DB, role));
  })

  .get("/stats", impact, async (c) => c.json(await loadStats(c.env.DB)))

  .get("/export/:file", mentor, async (c) => {
    const name = /^(\w+)\.csv$/.exec(c.req.param("file"))?.[1] ?? "";
    if (!isExportName(name)) return notFound("Unknown export");
    const rows = await runExport(c.env.DB, name);
    return new Response(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}.csv"`,
      },
    });
  })

  .get("/geocode", impact, async (c) => {
    const place = z
      .string()
      .max(200)
      .catch("")
      .parse(c.req.query("q") ?? "");
    const found = await geocode(c.env, place);
    return c.json(found ?? { error: "No match, or maps are not set up" });
  });
