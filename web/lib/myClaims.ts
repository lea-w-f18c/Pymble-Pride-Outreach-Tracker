import type { OwnClaimKey } from "../../src/shared/types";
import { local, STORAGE_KEYS } from "./storage";

const MAX_REMEMBERED = 200;

const isClaimKey = (value: unknown): value is OwnClaimKey =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as OwnClaimKey).id === "number" &&
  typeof (value as OwnClaimKey).key === "string";

/**
 * Students are not signed in, so each hour claim they send comes back with a private key. The
 * keys live in this browser; holding the key is what lets them see, edit or withdraw the claim.
 */
export function loadClaimKeys(): OwnClaimKey[] {
  try {
    const parsed: unknown = JSON.parse(local.get(STORAGE_KEYS.claims) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isClaimKey) : [];
  } catch {
    return [];
  }
}

export function saveClaimKeys(keys: OwnClaimKey[]): void {
  local.set(STORAGE_KEYS.claims, JSON.stringify(keys.slice(-MAX_REMEMBERED)));
}

export function rememberClaim(claim: OwnClaimKey): void {
  saveClaimKeys([...loadClaimKeys(), claim]);
}

export const keyForClaim = (id: number): string | undefined =>
  loadClaimKeys().find((k) => k.id === id)?.key;
