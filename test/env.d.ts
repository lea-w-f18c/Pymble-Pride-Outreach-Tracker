import type { D1Migration } from "@cloudflare/vitest-plugin";
import type { Bindings } from "../src/env";
import type app from "../src/index";

declare global {
  namespace Cloudflare {
    interface Env extends Bindings {
      TEST_MIGRATIONS: D1Migration[];
    }
    // Types `exports.default.fetch()` in tests as the real app.
    interface GlobalProps {
      mainModule: { default: typeof app };
    }
  }
}

export {};
