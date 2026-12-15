import type { Role } from "./shared/constants";

/** Everything Cloudflare gives the Worker: bindings, variables and secrets. */
export interface Bindings {
  DB: D1Database;
  /**
   * Password for the very first sign-in: username "admin" with this password creates the first
   * super admin, but only while there is no super admin yet. It does nothing after that.
   */
  MENTOR_CODE?: string;
  /** Server-side LocationIQ key, used to turn place names into coordinates; falls back to the map key. */
  LOCATIONIQ_KEY?: string;
  /** `us1` or `eu1`. */
  LOCATIONIQ_REGION?: string;
  /** Optional separate LocationIQ key for map tiles; falls back to LOCATIONIQ_KEY. Never sent to a browser. */
  LOCATIONIQ_MAP_KEY?: string;
  /** Comma-separated origins allowed to call the API from another site. Empty = same origin only. */
  ALLOWED_ORIGIN?: string;
}

/** The signed-in person making a request. */
export interface AuthUser {
  id: number;
  username: string;
  role: Role;
  /** 0 = none, 1 = admin, 2 = super admin. */
  adminLevel: number;
  /** The member record this account logs hours for, if any. */
  studentId: number | null;
}

export interface Variables {
  /** Set by the auth middleware; null when the caller is not signed in. */
  user: AuthUser | null;
  role: Role | null;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
