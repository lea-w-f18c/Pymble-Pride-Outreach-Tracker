import { Hono } from "hono";
import { all } from "../db/client";
import { findActiveStudent, listPickableStudents } from "../db/students";
import { unauthorized } from "../errors";
import { listActiveTeams } from "../db/teams";
import type { AppEnv } from "../env";
import { idParam, parseBody } from "../lib/validate";
import { editOwnHours, listOwnEntries, submitHours, withdrawOwnHours } from "../services/hours";
import { callerKey } from "../services/rateLimit";
import { editOwnHoursBody, mineBody, ownEntryKey, submitHoursBody } from "../shared/schemas";
import type { PublicActivity } from "../shared/types";

/** Hour claims and the lists behind them. Like everything else, these need a sign-in. */
export const publicRoutes = new Hono<AppEnv>()
  .get("/teams", async (c) => c.json(await listActiveTeams(c.env.DB)))

  // A student only ever sees themselves, so they cannot browse other members' names.
  .get("/students", async (c) => {
    const user = c.get("user") ?? unauthorized();
    if (user.role !== "student") return c.json(await listPickableStudents(c.env.DB));
    const self = user.studentId ? await findActiveStudent(c.env.DB, user.studentId) : null;
    return c.json(self ? [self] : []);
  })

  .get("/activities", async (c) =>
    c.json(
      await all<PublicActivity>(
        c.env.DB,
        `SELECT a.id, a.name, t.name AS type, a.activity_date AS date
         FROM activities a JOIN activity_types t ON t.id = a.type_id
         WHERE a.status != 'rejected' ORDER BY a.activity_date DESC, a.id DESC LIMIT 200`,
      ),
    ),
  )

  .post("/hours", async (c) => {
    const input = await parseBody(c, submitHoursBody);
    const result = await submitHours(
      c.env,
      await callerKey(c.req.raw),
      input,
      c.get("user") ?? unauthorized(),
    );
    return c.json({ ok: true, ...result }, 201);
  })

  .patch("/hours/:id", async (c) => {
    const input = await parseBody(c, editOwnHoursBody);
    await editOwnHours(c.env, await callerKey(c.req.raw), idParam(c), input);
    return c.json({ ok: true });
  })

  .delete("/hours/:id", async (c) => {
    const { key } = await parseBody(c, ownEntryKey);
    await withdrawOwnHours(c.env.DB, idParam(c), key);
    return c.json({ ok: true });
  })

  .post("/mine", async (c) => {
    const { entries } = await parseBody(c, mineBody);
    return c.json(await listOwnEntries(c.env.DB, entries));
  });
