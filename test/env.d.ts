import type { D1Migration } from "@cloudflare/vitest-plugin";

declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      IMPACT_CODE: string;
      MENTOR_CODE: string;
      TEST_MIGRATIONS: D1Migration[];
    }
    // Lets `exports.default.fetch()` in tests be typed. Step 2 points this at the real src/index.ts.
    interface GlobalProps {
      mainModule: {
        default: ExportedHandler<Env> & { fetch: NonNullable<ExportedHandler<Env>["fetch"]> };
      };
    }
  }
}

export {};
