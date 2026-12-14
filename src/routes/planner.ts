import { Hono } from "hono";
import { definedFields, type Fields } from "../db/client";
import {
  createPlannerItem,
  deletePlannerItem,
  updatePlannerItem,
  type PlannerKind,
} from "../db/planner";
import type { AppEnv } from "../env";
import { idParam, parseBody } from "../lib/validate";
import { requireRole } from "../middleware/auth";
import { plannerSchemas } from "../shared/schemas";

const impact = requireRole("impact");

const KINDS: readonly PlannerKind[] = ["calendar", "tasks", "prints"];

/** Values filled in when a field is left out of a create request. */
const CREATE_DEFAULTS: Record<PlannerKind, Fields> = {
  calendar: { place: "", notes: "" },
  tasks: { owner_name: "", due_date: null, status: "To do" },
  prints: { material: "", grams: 0, status: "Queued" },
};

/**
 * Registers POST /<kind>, PATCH /<kind>/:id and DELETE /<kind>/:id. The three lists differ only
 * in their fields, so one function builds all of them from their schemas.
 */
function registerPlanner(app: Hono<AppEnv>, kind: PlannerKind): void {
  const { create, update } = plannerSchemas[kind];

  app.post(`/${kind}`, impact, async (c) => {
    const input = await parseBody(c, create);
    const id = await createPlannerItem(c.env.DB, kind, {
      ...CREATE_DEFAULTS[kind],
      ...definedFields(input),
    });
    return c.json({ id }, 201);
  });

  app.patch(`/${kind}/:id`, impact, async (c) => {
    const input = await parseBody(c, update);
    await updatePlannerItem(c.env.DB, kind, idParam(c), definedFields(input));
    return c.json({ ok: true });
  });

  app.delete(`/${kind}/:id`, impact, async (c) => {
    await deletePlannerItem(c.env.DB, kind, idParam(c));
    return c.json({ ok: true });
  });
}

/** Calendar events, workshop tasks and 3D print jobs. */
export const plannerApp = new Hono<AppEnv>();
for (const kind of KINDS) registerPlanner(plannerApp, kind);
