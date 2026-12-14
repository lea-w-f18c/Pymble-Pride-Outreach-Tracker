import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("test harness", () => {
  it("serves the public teams list from a freshly migrated database", async () => {
    const res = await exports.default.fetch("https://example.com/api/public/teams");
    expect(res.status).toBe(200);
    const teams = await res.json<{ program: string; number: string }[]>();
    expect(teams.map((t) => `${t.program}${t.number}`)).toEqual(["FRC6510", "FTC23636"]);
  });
});
