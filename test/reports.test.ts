import { beforeAll, describe, expect, it } from "vitest";
import { toCsv } from "../src/lib/csv";
import { call, createActivity, signInBoth, type Session } from "./helpers";

let session: Session;

beforeAll(async () => {
  session = await signInBoth();
});

describe("CSV exports", () => {
  it("lets a mentor download each report as a CSV attachment", async () => {
    await createActivity(session.impact, { name: "Export check" });
    for (const name of ["activities", "hour_entries", "students", "teams", "months", "types"]) {
      const reply = await call<string>(`/api/export/${name}.csv`, { token: session.mentor });
      expect(reply.status, name).toBe(200);
      expect(reply.headers.get("Content-Type"), name).toBe("text/csv; charset=utf-8");
      expect(reply.headers.get("Content-Disposition"), name).toBe(
        `attachment; filename="${name}.csv"`,
      );
    }

    const activities = await call<string>("/api/export/activities.csv", { token: session.mentor });
    expect(activities.body.split("\n")[0]).toContain("activity_id,name,type");
    expect(activities.body).toContain('"Export check"');
  });

  it("answers 404 for an unknown report and 403 for the impact role", async () => {
    expect((await call("/api/export/secrets.csv", { token: session.mentor })).status).toBe(404);
    expect((await call("/api/export/constructor.csv", { token: session.mentor })).status).toBe(404);
    expect((await call("/api/export/teams.csv", { token: session.impact })).status).toBe(403);
  });

  it("neutralises spreadsheet formulas in cell values", async () => {
    await createActivity(session.impact, { name: "=HYPERLINK(1)" });
    const reply = await call<string>("/api/export/activities.csv", { token: session.mentor });
    expect(reply.body).toContain(`"'=HYPERLINK(1)"`);
    expect(reply.body).not.toContain(`"=HYPERLINK(1)"`);
  });
});

describe("toCsv", () => {
  it("quotes cells, doubles quotes and leaves nulls empty", () => {
    expect(toCsv([{ a: 'say "hi"', b: null, c: 3 }])).toBe('a,b,c\n"say ""hi""","","3"');
  });

  it("prefixes formula starters including tab and return", () => {
    const row = { a: "=1+1", b: "+1", c: "-1", d: "@x", e: "\tx", f: "\rx", g: "safe" };
    expect(toCsv([row]).split("\n")[1]).toBe(`"'=1+1","'+1","'-1","'@x","'\tx","'\rx","safe"`);
  });

  it("returns an empty string when there are no rows", () => {
    expect(toCsv([])).toBe("");
  });
});

describe("config and geocoding", () => {
  it("says the map is available without ever revealing a key", async () => {
    const reply = await call("/api/config", { token: session.impact });
    expect(reply.body).toEqual({ map_enabled: true });
    expect(JSON.stringify(reply.body)).not.toContain("test-secret-map-key");
  });

  it("explains that look-ups are unavailable when LocationIQ is not set up", async () => {
    const reply = await call<{ error: string }>("/api/geocode?q=Sydney", { token: session.impact });
    expect(reply.status).toBe(200);
    expect(reply.body.error).toBe("No match, or maps are not set up");
  });
});

describe("snapshot", () => {
  it("includes the role, teams, activity types in use and the planner lists", async () => {
    const reply = await call("/api/data", { token: session.mentor });
    expect(reply.body).toMatchObject({ role: "mentor" });
    for (const key of [
      "teams",
      "students",
      "helped_teams",
      "activities",
      "calendar",
      "tasks",
      "prints",
    ]) {
      expect(Array.isArray(reply.body[key]), key).toBe(true);
    }
  });
});
