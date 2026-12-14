import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Runs before every test file: brings the isolated test database up to date.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
