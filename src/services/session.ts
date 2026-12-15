import {
  createSession,
  deleteSession,
  findSessionUser,
  purgeExpiredSessions,
  purgeOldAttempts,
} from "../db/auth";
import { countSuperAdmins, createUser, findUserById, findUserByUsername } from "../db/users";
import type { AuthUser, Bindings } from "../env";
import { unauthorized } from "../errors";
import { randomToken, secretsMatch, sha256Hex } from "../lib/crypto";
import { nowSeconds } from "../lib/numbers";
import { hashPassword, UNKNOWN_USER_HASH, verifyPassword } from "../lib/password";
import { ADMIN_LEVEL, LIMITS, SESSION_SECONDS } from "../shared/constants";
import type { LoginResponse } from "../shared/types";
import { assertNotLimited, recordUse } from "./rateLimit";

/** The username that the very first sign-in uses (see MENTOR_CODE). */
export const FIRST_ADMIN_USERNAME = "admin";

const WRONG = "That username or password is not right";

/**
 * Creates the first super admin: username "admin" with the MENTOR_CODE secret as the password.
 * Only works while no super admin exists, so it cannot be used to take over later.
 */
async function createFirstAdmin(env: Bindings, username: string, password: string) {
  if (username.toLowerCase() !== FIRST_ADMIN_USERNAME || !env.MENTOR_CODE) return null;
  if (!(await secretsMatch(password, env.MENTOR_CODE))) return null;
  if ((await countSuperAdmins(env.DB)) > 0) return null;
  try {
    const id = await createUser(env.DB, {
      username: FIRST_ADMIN_USERNAME,
      passwordHash: await hashPassword(password),
      role: "mentor",
      adminLevel: ADMIN_LEVEL.super,
      studentId: null,
    });
    return await findUserById(env.DB, id);
  } catch {
    return null; // someone else created it a moment ago; the normal check below decides
  }
}

/** Checks a username and password. Wrong answers count towards a lock-out. */
export async function signIn(
  env: Bindings,
  caller: string,
  username: string,
  password: string,
): Promise<LoginResponse> {
  // Limited by address, and also by username so a spread-out guesser is slowed down too.
  const perName = await sha256Hex(`user|${username.toLowerCase()}`);
  await assertNotLimited(
    env.DB,
    caller,
    "login",
    LIMITS.login,
    "Too many wrong attempts. Try again in 10 minutes.",
  );
  await assertNotLimited(
    env.DB,
    perName,
    "login",
    LIMITS.loginPerUser,
    "Too many wrong attempts. Try again in 10 minutes.",
  );

  const found = await findUserByUsername(env.DB, username);
  // Always do the same work, so a missing username takes as long as a wrong password.
  const correct = await verifyPassword(password, found?.password_hash ?? UNKNOWN_USER_HASH);
  const user =
    found && correct ? found : found ? null : await createFirstAdmin(env, username, password);
  if (!user) {
    await Promise.all([recordUse(env.DB, caller, "login"), recordUse(env.DB, perName, "login")]);
    return unauthorized(WRONG);
  }

  const token = randomToken();
  const now = nowSeconds();
  const expiresAt = now + SESSION_SECONDS;
  await createSession(env.DB, await sha256Hex(token), user.id, expiresAt);
  // Housekeeping rides along with each sign-in so no scheduled job is needed.
  await purgeExpiredSessions(env.DB, now);
  await purgeOldAttempts(env.DB, now - 86400);
  return {
    token,
    role: user.role,
    username: user.username,
    admin_level: user.admin_level,
    student_id: user.student_id,
    expires_at: expiresAt,
  };
}

export async function userFromAuthorization(
  db: D1Database,
  header: string | undefined,
): Promise<AuthUser | null> {
  if (!header?.startsWith("Bearer ")) return null;
  return findSessionUser(db, await sha256Hex(header.slice(7)), nowSeconds());
}

export const tokenHashFrom = (header: string | undefined): Promise<string> =>
  sha256Hex(header?.startsWith("Bearer ") ? header.slice(7) : "");

export async function signOut(db: D1Database, header: string | undefined): Promise<void> {
  if (header?.startsWith("Bearer ")) await deleteSession(db, await sha256Hex(header.slice(7)));
}
