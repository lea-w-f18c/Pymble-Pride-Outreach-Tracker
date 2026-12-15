// Pymble Pride Outreach Tracker API: a Cloudflare Worker with a D1 database.
// Secrets (set in GitHub, pushed by the deploy workflow): MENTOR_CODE (first sign-in only), LOCATIONIQ_MAP_KEY.

import { Hono } from "hono";
import type { AppEnv } from "./env";
import { HttpError } from "./errors";
import { authenticate, requireSignIn } from "./middleware/auth";
import { corsFromEnv } from "./middleware/cors";
import { activityRoutes } from "./routes/activities";
import { groupRoutes } from "./routes/groups";
import { peopleRoutes } from "./routes/people";
import { plannerApp } from "./routes/planner";
import { publicRoutes } from "./routes/public";
import { reportRoutes } from "./routes/reports";
import { sessionRoutes } from "./routes/session";
import { userRoutes } from "./routes/users";

const api = new Hono<AppEnv>({ strict: false })
  .use(corsFromEnv)
  .use(authenticate)
  .use(requireSignIn) // nothing below is reachable without a sign-in, except login and logout
  .route("/", sessionRoutes)
  .route("/public", publicRoutes)
  .route("/", reportRoutes)
  .route("/", activityRoutes)
  .route("/", groupRoutes)
  .route("/", userRoutes)
  .route("/", peopleRoutes)
  .route("/", plannerApp);

const app = new Hono<AppEnv>({ strict: false })
  .route("/api", api)
  .notFound((c) => c.json({ error: "Not found" }, 404))
  .onError((error, c) => {
    if (error instanceof HttpError) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: "Something went wrong" }, 500);
  });

export default app;
/** The route tree, for a fully typed API client in the frontend. */
export type AppType = typeof api;
