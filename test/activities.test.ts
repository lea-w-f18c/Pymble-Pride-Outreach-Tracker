import { beforeAll, describe, expect, it } from "vitest";
import type { Snapshot } from "../src/shared/types";
import {
  call,
  createActivity,
  registerStudent,
  seededTeamIds,
  signInBoth,
  type Session,
} from "./helpers";

let session: Session;
let teams: { pride: number; bees: number };

beforeAll(async () => {
  session = await signInBoth();
  teams = await seededTeamIds();
});

const snapshotActivity = async (id: number) => {
  const data = await call<Snapshot>("/api/data", { token: session.impact });
  return data.body.activities.find((a) => a.id === id);
};

describe("creating activities", () => {
  it("stores the activity with its teams and shows it in the snapshot", async () => {
    const id = await createActivity(session.impact, {
      name: "School visit",
      type: "Mentoring",
      people_reached: 25,
      other_teams_helped: 2,
      location_text: "Pymble",
      team_ids: [teams.pride, teams.bees],
    });

    expect(await snapshotActivity(id)).toMatchObject({
      name: "School visit",
      type: "Mentoring",
      date: "2026-12-01",
      people_reached: 25,
      other_teams_helped: 2,
      location_text: "Pymble",
      status: "pending",
      team_ids: [teams.pride, teams.bees],
      helped_team_ids: [],
      entries: [],
    });
  });

  it("defaults the counts to zero and ignores duplicate or junk team ids", async () => {
    const id = await createActivity(session.impact, {
      people_reached: undefined,
      team_ids: [teams.bees, teams.bees, "x", 1.5],
    });
    expect(await snapshotActivity(id)).toMatchObject({
      people_reached: 0,
      other_teams_helped: 0,
      team_ids: [teams.bees],
    });
  });

  it("explains what is wrong in plain words", async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ name: "x" }, "Activity name must be 2 to 120 characters"],
      [{ name: undefined }, "Activity name must be 2 to 120 characters"],
      [{ date: "14/12/2026" }, "Date must look like 2026-12-14"],
      [{ date: "2026-02-31" }, "Date must look like 2026-12-14"],
      [{ type: "Party" }, "Choose a valid activity type"],
      [{ people_reached: -1 }, "People reached must be between 0 and 10000000"],
      [{ people_reached: "lots" }, "People reached must be between 0 and 10000000"],
      [{ team_ids: [99999] }, "One of the selected teams does not exist"],
      [{ helped_team_ids: [99999] }, "One of the selected helped teams does not exist"],
    ];
    for (const [overrides, message] of cases) {
      const teamsForBody = { team_ids: [teams.pride] };
      const reply = await call<{ error: string }>("/api/activities", {
        method: "POST",
        token: session.impact,
        body: {
          name: "Valid name",
          type: "Event",
          date: "2026-12-01",
          ...teamsForBody,
          ...overrides,
        },
      });
      expect(reply.status, JSON.stringify(overrides)).toBe(400);
      expect(reply.body.error, JSON.stringify(overrides)).toBe(message);
    }
  });
});

describe("editing activities", () => {
  it("changes only the fields that were sent and keeps the team lists", async () => {
    const id = await createActivity(session.impact, { team_ids: [teams.pride, teams.bees] });

    const reply = await call(`/api/activities/${String(id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { name: "Renamed demo" },
    });
    expect(reply.status).toBe(200);

    expect(await snapshotActivity(id)).toMatchObject({
      name: "Renamed demo",
      people_reached: 40,
      team_ids: [teams.pride, teams.bees],
    });
  });

  it("replaces the team list only when one is sent", async () => {
    const id = await createActivity(session.impact, { team_ids: [teams.pride, teams.bees] });
    await call(`/api/activities/${String(id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { team_ids: [teams.bees], type: "Donation", date: "2026-11-30" },
    });
    expect(await snapshotActivity(id)).toMatchObject({
      team_ids: [teams.bees],
      type: "Donation",
      date: "2026-11-30",
    });
  });

  it("lists the other teams we helped", async () => {
    const helped = await call<{ id: number }>("/api/helped-teams", {
      method: "POST",
      token: session.mentor,
      body: { program: "FLL", number: "1001", name: "Lego Lions" },
    });
    const id = await createActivity(session.impact, { helped_team_ids: [helped.body.id] });
    expect((await snapshotActivity(id))?.helped_team_ids).toEqual([helped.body.id]);
  });
});

describe("reviewing and deleting", () => {
  it("lets a mentor approve with a comment", async () => {
    const id = await createActivity(session.impact);
    const reply = await call(`/api/activities/${String(id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved", comment: "  Great work  " },
    });
    expect(reply.status).toBe(200);
    expect(await snapshotActivity(id)).toMatchObject({ status: "approved", comment: "Great work" });
  });

  it("rejects an unknown review status", async () => {
    const id = await createActivity(session.impact);
    const reply = await call<{ error: string }>(`/api/activities/${String(id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "maybe" },
    });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toBe("Bad status");
  });

  it("deletes an activity together with its claims", async () => {
    const id = await createActivity(session.impact);
    const claim = await call<{ id: number }>("/api/public/hours", {
      method: "POST",
      ip: "10.1.0.1",
      token: session.impact,
      body: {
        activity_id: id,
        student_id: await registerStudent(session.mentor, "Sam Rowe"),
        hours: 1,
        team_ids: [teams.pride],
      },
    });
    expect(claim.status).toBe(201);

    const deleted = await call(`/api/activities/${String(id)}`, {
      method: "DELETE",
      token: session.mentor,
    });
    expect(deleted.status).toBe(200);
    expect(await snapshotActivity(id)).toBeUndefined();

    const data = await call<Snapshot>("/api/data", { token: session.impact });
    const orphans = data.body.activities
      .flatMap((a) => a.entries)
      .filter((e) => e.id === claim.body.id);
    expect(orphans).toEqual([]);
  });
});
