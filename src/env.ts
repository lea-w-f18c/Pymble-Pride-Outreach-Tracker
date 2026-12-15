import type { Role } from "./shared/constants";

/** Everything Cloudflare gives the Worker: bindings, variables and secrets. */
export interface Bindings {
  DB: D1Database;
  /** Sign-in code for students, who can only log their hours. Unset means students cannot sign in. */
  STUDENT_CODE?: string;
  /** Sign-in code for the Impact team. */
  IMPACT_CODE?: string;
  /** Sign-in code for mentors (a mentor code also works for the Impact role). */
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

export interface Variables {
  /** Set by the auth middleware; null when the caller is not signed in. */
  role: Role | null;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
