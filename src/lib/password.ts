/** Password hashing with PBKDF2-SHA256 from the Web Crypto API (no packages needed in a Worker). */

/** 100,000 is the most iterations Cloudflare Workers allow. */
const ITERATIONS = 100_000;

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/** Stored as `pbkdf2-sha256$iterations$salt$hash`, so the cost can be raised later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2-sha256$${String(ITERATIONS)}$${toHex(salt)}$${toHex(hash)}`;
}

/** A hash nobody has the password for, used to spend the same time when a username does not exist. */
export const UNKNOWN_USER_HASH = `pbkdf2-sha256$${String(ITERATIONS)}$${"00".repeat(16)}$${"00".repeat(32)}`;

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, rounds, salt, expected] = stored.split("$");
  const iterations = Number(rounds);
  if (scheme !== "pbkdf2-sha256" || !salt || !expected || !Number.isInteger(iterations))
    return false;
  const actual = await derive(password, fromHex(salt), iterations);
  const wanted = fromHex(expected);
  if (wanted.length !== actual.length) return false;
  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= (actual[i] ?? 0) ^ (wanted[i] ?? 0);
  return difference === 0;
}
