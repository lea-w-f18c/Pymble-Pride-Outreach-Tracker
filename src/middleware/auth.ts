import { defineMiddleware } from "hono/handler";
import type { AppEnv } from "../env";
import { forbidden, unauthorized } from "../errors";
import { roleFromAuthorization } from "../services/session";
import { ROLE_LEVEL, type Role } from "../shared/constants";

/** Works out who is calling (from the Bearer token, if any) and stores it on the request. */
export const authenticate = defineMiddleware<AppEnv>(async (c, next) => {
  c.set("role", await roleFromAuthorization(c.env.DB, c.req.header("Authorization")));
  await next();
});

/** Guards a route: `requireRole("mentor")` lets mentors in, `requireRole("impact")` lets both roles in. */
export const requireRole = (minimum: Role) =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const role = c.get("role");
    if (!role) return unauthorized();
    if (ROLE_LEVEL[role] < ROLE_LEVEL[minimum]) return forbidden();
    await next();
  });
