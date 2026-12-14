import type { Role } from "../../src/shared/constants";
import { configureApi } from "../lib/api";
import { client } from "../lib/client";
import { errorMessage } from "../lib/format";
import { reloadData } from "./data";
import { navigate } from "./route";
import { forgetSignIn, rememberSignIn, token } from "./session";
import { flash } from "./toast";

export async function signIn(role: Role, code: string): Promise<void> {
  const result = await client.login(role, code);
  rememberSignIn(result.token, result.role);
  await reloadData();
  navigate("sessions");
}

/** `expired` means the server already ended the session, so there is nothing to tell it. */
export async function signOut(expired = false): Promise<void> {
  if (token.value && !expired) await client.logout().catch(() => undefined);
  forgetSignIn();
  navigate("claim");
  await reloadData().catch((error: unknown) => {
    flash(errorMessage(error), true);
  });
}

configureApi({
  getToken: () => token.value,
  onExpired: () => {
    void signOut(true);
  },
});
