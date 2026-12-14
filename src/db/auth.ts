import type { Role } from "../shared/constants";
import { first, insert, run } from "./client";

export async function createSession(
  db: D1Database,
  tokenHash: string,
  role: Role,
  expiresAt: number,
): Promise<void> {
  await run(
    db,
    "INSERT INTO auth_sessions(token_hash, role, expires_at) VALUES (?,?,?)",
    tokenHash,
    role,
    expiresAt,
  );
}

export async function findSessionRole(
  db: D1Database,
  tokenHash: string,
  now: number,
): Promise<Role | null> {
  const row = await first<{ role: Role }>(
    db,
    "SELECT role FROM auth_sessions WHERE token_hash = ? AND expires_at > ?",
    tokenHash,
    now,
  );
  return row?.role ?? null;
}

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
