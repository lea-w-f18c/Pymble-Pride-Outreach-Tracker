import { defineMiddleware } from "hono/handler";
import type { AppEnv } from "../env";
import { forbidden, unauthorized } from "../errors";
import { userFromAuthorization } from "../services/session";
import { ADMIN_LEVEL, ROLE_LEVEL, type Role } from "../shared/constants";

/** Works out who is calling (from the Bearer token, if any) and stores it on the request. */
export const authenticate = defineMiddleware<AppEnv>(async (c, next) => {
  const user = await userFromAuthorization(c.env.DB, c.req.header("Authorization"));
  c.set("user", user);
  c.set("role", user?.role ?? null);
  await next();
});

/** The only API paths a visitor who is not signed in may call. Everything else needs a sign-in. */
const OPEN_PATHS: ReadonlySet<string> = new Set(["/api/login", "/api/logout"]);

/** The only parts of the API a student can use: logging their hours, and their own account. */
const STUDENT_PREFIXES = ["/api/public/", "/api/account/"];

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
    if (role === "student" && !STUDENT_PREFIXES.some((p) => path.startsWith(p))) return forbidden();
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

/** Guards account management: admins and super admins only. */
export const requireAdmin = defineMiddleware<AppEnv>(async (c, next) => {
  const user = c.get("user");
  if (!user) return unauthorized();
  if (user.adminLevel < ADMIN_LEVEL.admin) return forbidden("Only an admin can do that");
  await next();
});
