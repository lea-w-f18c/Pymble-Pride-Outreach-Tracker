import { Hono } from "hono";
import type { AppEnv } from "../env";
import { parseBody } from "../lib/validate";
import { callerKey } from "../services/rateLimit";
import { signIn, signOut } from "../services/session";
import { loginBody } from "../shared/schemas";

export const sessionRoutes = new Hono<AppEnv>()
  .post("/login", async (c) => {
    const { role, code } = await parseBody(c, loginBody);
    const caller = await callerKey(c.req.raw);
    return c.json(await signIn(c.env, caller, role, code));
  })
  .post("/logout", async (c) => {
    await signOut(c.env.DB, c.req.header("Authorization"));
    return c.json({ ok: true });
  });
