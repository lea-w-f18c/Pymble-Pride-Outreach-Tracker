import type { AuthUser } from "../env";
import { first, insert, run } from "./client";

export async function createSession(
  db: D1Database,
  tokenHash: string,
  userId: number,
  expiresAt: number,
): Promise<void> {
  await run(
    db,
    "INSERT INTO auth_sessions(token_hash, user_id, expires_at) VALUES (?,?,?)",
    tokenHash,
    userId,
    expiresAt,
  );
}

/** Who a token belongs to. Their role and admin level are read now, so changes apply at once. */
export const findSessionUser = (
  db: D1Database,
  tokenHash: string,
  now: number,
): Promise<AuthUser | null> =>
  first<AuthUser>(
    db,
    `SELECT u.id, u.username, u.role, u.admin_level AS adminLevel, u.student_id AS studentId
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    tokenHash,
    now,
  );

export const deleteSession = (db: D1Database, tokenHash: string): Promise<void> =>
  run(db, "DELETE FROM auth_sessions WHERE token_hash = ?", tokenHash);

export const purgeExpiredSessions = (db: D1Database, now: number): Promise<void> =>
  run(db, "DELETE FROM auth_sessions WHERE expires_at < ?", now);

export async function countAttempts(
  db: D1Database,
  ipHash: string,
  kind: string,
  since: number,
): Promise<number> {
  const row = await first<{ n: number }>(
    db,
    "SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ? AND kind = ? AND at > ?",
    ipHash,
    kind,
    since,
  );
  return row?.n ?? 0;
}

export async function recordAttempt(
  db: D1Database,
  ipHash: string,
  kind: string,
  at: number,
): Promise<void> {
  await insert(
    db,
    "INSERT INTO login_attempts(ip_hash, kind, at) VALUES (?,?,?)",
    ipHash,
    kind,
    at,
  );
}

export const purgeOldAttempts = (db: D1Database, before: number): Promise<void> =>
  run(db, "DELETE FROM login_attempts WHERE at < ?", before);
