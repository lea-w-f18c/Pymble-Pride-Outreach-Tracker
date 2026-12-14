import { Hono } from "hono";
import { deleteActivity, reviewActivity } from "../db/activities";
import { deleteEvidence, findEvidenceFile } from "../db/evidence";
import type { AppEnv } from "../env";
import { notFound } from "../errors";
import { fromBase64 } from "../lib/base64";
import { idParam, parseBody } from "../lib/validate";
import { requireRole } from "../middleware/auth";
import { createActivityFromInput, updateActivityFromInput } from "../services/activities";
import { attachEvidence } from "../services/evidence";
import { reviewHours } from "../services/hours";
import {
  createActivityBody,
  reviewActivityBody,
  reviewHoursBody,
  updateActivityBody,
} from "../shared/schemas";

const impact = requireRole("impact");
const mentor = requireRole("mentor");

/** Files a browser can show in the page; everything else is downloaded. */
const isInline = (mime: string): boolean => mime.startsWith("image/") || mime === "application/pdf";

export const activityRoutes = new Hono<AppEnv>()
  .post("/activities", impact, async (c) => {
    const input = await parseBody(c, createActivityBody);
    return c.json({ id: await createActivityFromInput(c.env.DB, input) }, 201);
  })

  .patch("/activities/:id", impact, async (c) => {
    const input = await parseBody(c, updateActivityBody);
    await updateActivityFromInput(c.env.DB, idParam(c), input);
    return c.json({ ok: true });
  })

  .delete("/activities/:id", mentor, async (c) => {
    await deleteActivity(c.env.DB, idParam(c));
    return c.json({ ok: true });
  })

  .post("/activities/:id/review", mentor, async (c) => {
    const { status, comment } = await parseBody(c, reviewActivityBody);
    await reviewActivity(c.env.DB, idParam(c), status, comment ?? "");
    return c.json({ ok: true });
  })

  .post("/hours/:id/review", mentor, async (c) => {
    const { status, student_id } = await parseBody(c, reviewHoursBody);
    await reviewHours(c.env.DB, idParam(c), status, student_id);
    return c.json({ ok: true });
  })

  .post("/activities/:id/evidence", impact, async (c) => {
    const id = await attachEvidence(c.env.DB, idParam(c), c.req.raw);
    return c.json({ id }, 201);
  })

  .get("/evidence/:id/file", impact, async (c) => {
    const file = (await findEvidenceFile(c.env.DB, idParam(c))) ?? notFound();
    return new Response(fromBase64(file.data_b64), {
      headers: {
        "Content-Type": file.mime,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Disposition": `${isInline(file.mime) ? "inline" : "attachment"}; filename="${file.filename.replace(/[^\w.\- ]/g, "_")}"`,
      },
    });
  })

  .delete("/evidence/:id", mentor, async (c) => {
    await deleteEvidence(c.env.DB, idParam(c));
    return c.json({ ok: true });
  });
