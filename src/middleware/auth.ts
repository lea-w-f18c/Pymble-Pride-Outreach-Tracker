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

/** The only API paths a visitor who is not signed in may call. Everything else needs a sign-in. */
const OPEN_PATHS: ReadonlySet<string> = new Set(["/api/login", "/api/logout"]);

/** The only part of the API a student sign-in can use: logging hours and the lists behind that. */
const STUDENT_PREFIX = "/api/public/";

/**
 * Closes the whole API to anyone who is not signed in. It runs before every route (and before the
 * "not found" answer), so a route added later is guarded by default and has to be opened on purpose.
 * Students are refused everything outside the hour-claim routes, for the same reason.
 */
export const requireSignIn = defineMiddleware<AppEnv>(async (c, next) => {
  const path = c.req.path.replace(/\/+$/, "");
  if (!OPEN_PATHS.has(path)) {
    const role = c.get("role");
    if (!role) return unauthorized();
    if (role === "student" && !path.startsWith(STUDENT_PREFIX)) return forbidden();
  }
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
