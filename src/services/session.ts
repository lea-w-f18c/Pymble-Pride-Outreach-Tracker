import {
  createSession,
  deleteSession,
  findSessionRole,
  purgeExpiredSessions,
  purgeOldAttempts,
} from "../db/auth";
import type { Bindings } from "../env";
import { unauthorized } from "../errors";
import { randomToken, secretsMatch, sha256Hex } from "../lib/crypto";
import { nowSeconds } from "../lib/numbers";
import { LIMITS, SESSION_SECONDS, type Role } from "../shared/constants";
import type { LoginResponse } from "../shared/types";
import { assertNotLimited, recordUse } from "./rateLimit";

const matches = async (code: string, secret: string | undefined): Promise<boolean> =>
  !!secret && (await secretsMatch(code, secret));

/**
 * The Impact role accepts either code, since mentors can do everything the Impact team can.
 * The mentor role needs the mentor code, and students have their own. Wrong codes count towards a lock-out.
 */
export async function signIn(
  env: Bindings,
  caller: string,
  requested: Role,
  code: string,
): Promise<LoginResponse> {
  await assertNotLimited(
    env.DB,
    caller,
    "login",
    LIMITS.login,
    "Too many wrong codes. Try again in 10 minutes.",
  );

  const [isMentor, isImpact, isStudent] = await Promise.all([
    matches(code, env.MENTOR_CODE),
    matches(code, env.IMPACT_CODE),
    matches(code, env.STUDENT_CODE),
  ]);
  const allowed = { mentor: isMentor, impact: isImpact || isMentor, student: isStudent }[requested];
  if (!allowed) {
    await recordUse(env.DB, caller, "login");
    return unauthorized("That code is not right");
  }

  const token = randomToken();
  const now = nowSeconds();
  const expiresAt = now + SESSION_SECONDS;
  await createSession(env.DB, await sha256Hex(token), requested, expiresAt);
  // Housekeeping rides along with each sign-in so no scheduled job is needed.
  await purgeExpiredSessions(env.DB, now);
  await purgeOldAttempts(env.DB, now - 86400);
  return { token, role: requested, expires_at: expiresAt };
}

export async function roleFromAuthorization(
  db: D1Database,
  header: string | undefined,
): Promise<Role | null> {
  if (!header?.startsWith("Bearer ")) return null;
  return findSessionRole(db, await sha256Hex(header.slice(7)), nowSeconds());
}

export async function signOut(db: D1Database, header: string | undefined): Promise<void> {
  if (header?.startsWith("Bearer ")) await deleteSession(db, await sha256Hex(header.slice(7)));
}
