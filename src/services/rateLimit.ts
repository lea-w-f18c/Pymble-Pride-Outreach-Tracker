import { countAttempts, recordAttempt } from "../db/auth";
import { tooManyRequests } from "../errors";
import { sha256Hex } from "../lib/crypto";
import { nowSeconds } from "../lib/numbers";

export interface Limit {
  readonly max: number;
  readonly windowSeconds: number;
}

/** Callers are identified by a salted hash of their IP, so raw addresses are never stored. */
export const callerKey = (request: Request): Promise<string> =>
  sha256Hex(`${request.headers.get("CF-Connecting-IP") ?? "unknown"}|outreach`);

export async function isLimited(
  db: D1Database,
  caller: string,
  kind: string,
  limit: Limit,
): Promise<boolean> {
  const attempts = await countAttempts(db, caller, kind, nowSeconds() - limit.windowSeconds);
  return attempts >= limit.max;
}

export const assertNotLimited = async (
  db: D1Database,
  caller: string,
  kind: string,
  limit: Limit,
  message: string,
): Promise<void> => {
  if (await isLimited(db, caller, kind, limit)) tooManyRequests(message);
};

export const recordUse = (db: D1Database, caller: string, kind: string): Promise<void> =>
  recordAttempt(db, caller, kind, nowSeconds());
