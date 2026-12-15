import { Hono } from "hono";
import type { AppEnv } from "../env";
import { unauthorized } from "../errors";
import { idParam, parseBody } from "../lib/validate";
import { requireAdmin } from "../middleware/auth";
import { callerKey } from "../services/rateLimit";
import { tokenHashFrom } from "../services/session";
import {
  addAccount,
  changeAccount,
  changeOwnPassword,
  listAccounts,
  removeAccount,
} from "../services/users";
import { changePasswordBody, createUserBody, updateUserBody } from "../shared/schemas";

const admin = requireAdmin;

/** Accounts. Managing them needs admin; changing your own password needs only a sign-in. */
export const userRoutes = new Hono<AppEnv>()
  .get("/users", admin, async (c) =>
    c.json(await listAccounts(c.env.DB, c.get("user") ?? unauthorized())),
  )

  .post("/users", admin, async (c) => {
    const input = await parseBody(c, createUserBody);
    const id = await addAccount(c.env, c.get("user") ?? unauthorized(), input);
    return c.json({ id }, 201);
  })

  .patch("/users/:id", admin, async (c) => {
    const input = await parseBody(c, updateUserBody);
    await changeAccount(c.env, c.get("user") ?? unauthorized(), idParam(c), input);
    return c.json({ ok: true });
  })

  .delete("/users/:id", admin, async (c) => {
    await removeAccount(c.env.DB, c.get("user") ?? unauthorized(), idParam(c));
    return c.json({ ok: true });
  })

  .post("/account/password", async (c) => {
    const input = await parseBody(c, changePasswordBody);
    await changeOwnPassword(
      c.env,
      c.get("user") ?? unauthorized(),
      await callerKey(c.req.raw),
      await tokenHashFrom(c.req.header("Authorization")),
      input,
    );
    return c.json({ ok: true });
  });
