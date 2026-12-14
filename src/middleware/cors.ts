import { cors } from "hono/cors";
import { defineMiddleware } from "hono/handler";
import type { AppEnv } from "../env";

/**
 * The app and API share one origin, so no CORS headers are needed. If ALLOWED_ORIGIN lists other
 * sites (comma-separated, or `*`), those may call the API from a browser too.
 */
export const corsFromEnv = defineMiddleware<AppEnv>((c, next) => {
  const allowed = (c.env.ALLOWED_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return cors({
    origin: (origin) => (allowed.includes("*") ? "*" : allowed.includes(origin) ? origin : ""),
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })(c, next);
});
