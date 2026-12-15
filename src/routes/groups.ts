import { Hono } from "hono";
import { isUniqueViolation } from "../db/client";
import { createGroup, deleteGroup, groupExists, organiseActivity, updateGroup } from "../db/groups";
import type { AppEnv } from "../env";
import { badRequest, conflict } from "../errors";
import { idParam, parseBody } from "../lib/validate";
import { requireRole } from "../middleware/auth";
import { createGroupBody, organiseActivityBody, updateGroupBody } from "../shared/schemas";

const impact = requireRole("impact");

/** Organising the Projects page: groups of sessions, and pinning. */
export const groupRoutes = new Hono<AppEnv>()
  .post("/groups", impact, async (c) => {
    const { name } = await parseBody(c, createGroupBody);
    try {
      return c.json({ id: await createGroup(c.env.DB, name) }, 201);
    } catch (error) {
      if (isUniqueViolation(error)) return conflict("There is already a group with that name");
      throw error;
    }
  })

  .patch("/groups/:id", impact, async (c) => {
    const { pinned, description } = await parseBody(c, updateGroupBody);
    await updateGroup(c.env.DB, idParam(c), {
      ...(pinned === undefined ? {} : { pinned }),
      ...(description === undefined ? {} : { description }),
    });
    return c.json({ ok: true });
  })

  .delete("/groups/:id", impact, async (c) => {
    await deleteGroup(c.env.DB, idParam(c));
    return c.json({ ok: true });
  })

  .patch("/activities/:id/organise", impact, async (c) => {
    const { group_id, pinned, description } = await parseBody(c, organiseActivityBody);
    if (group_id && !(await groupExists(c.env.DB, group_id))) badRequest("Group not found");
    await organiseActivity(c.env.DB, idParam(c), {
      ...(group_id === undefined ? {} : { groupId: group_id }),
      ...(pinned === undefined ? {} : { pinned }),
      ...(description === undefined ? {} : { description }),
    });
    return c.json({ ok: true });
  });
