import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));

  return {
    test: {
      projects: [
        {
          // The API: runs inside the Workers runtime against a throwaway local D1 database.
          plugins: [
            cloudflareTest({
              wrangler: { configPath: "./wrangler.toml" },
              miniflare: {
                // No real network from tests: anything the Worker fetches gets a 503.
                outboundService: () => new Response("no network in tests", { status: 503 }),
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  STUDENT_CODE: "test-student-code",
                  IMPACT_CODE: "test-impact-code",
                  MENTOR_CODE: "test-mentor-code",
                  LOCATIONIQ_MAP_KEY: "test-secret-map-key",
                },
              },
            }),
          ],
          test: {
            name: "worker",
            setupFiles: ["./test/apply-migrations.ts"],
            include: ["test/**/*.test.ts"],
          },
        },
        {
          // The app: components and helpers, in a simulated browser.
          test: {
            name: "web",
            environment: "happy-dom",
            include: ["web/**/*.test.{ts,tsx}"],
          },
        },
      ],
    },
  };
});
