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

const impact = requireRole("impact");
const mentor = requireRole("mentor");

/** Read-only endpoints: the app snapshot, statistics, CSV exports, place look-up and map config. */
export const reportRoutes = new Hono<AppEnv>()
  .get("/config", (c) => c.json({ map_key: c.env.LOCATIONIQ_MAP_KEY || null }))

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
