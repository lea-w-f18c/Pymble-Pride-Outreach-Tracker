import { beforeAll, describe, expect, it } from "vitest";
import type { OwnEntry, Snapshot, Student } from "../src/shared/types";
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
let alex: number;
let ipCounter = 0;
/** A fresh client address per test, so rate limits never leak between them. */
const freshIp = () => `10.2.0.${String((ipCounter += 1))}`;

beforeAll(async () => {
  session = await signInBoth();
  teams = await seededTeamIds();
  alex = await registerStudent(session.mentor, "Alex Chen");
});

async function submit(activityId: number, overrides: Record<string, unknown> = {}, ip = freshIp()) {
  return call<{ id: number; key: string; error?: string }>("/api/public/hours", {
    method: "POST",
    ip,
    token: session.impact,
    body: {
      activity_id: activityId,
      student_id: alex,
      hours: 1.5,
      team_ids: [teams.pride],
      note: "Set up the stall",
      ...overrides,
    },
  });
}

const entryIn = async (activityId: number, entryId: number) => {
  const data = await call<Snapshot>("/api/data", { token: session.impact });
  return data.body.activities
    .find((a) => a.id === activityId)
    ?.entries.find((e) => e.id === entryId);
};

describe("submitting hours", () => {
  it("records a pending claim in whole minutes and returns a private key", async () => {
    const activity = await createActivity(session.impact);
    const reply = await submit(activity, { hours: 1.25 });

    expect(reply.status).toBe(201);
    expect(reply.body.key).toHaveLength(64);
    expect(await entryIn(activity, reply.body.id)).toMatchObject({
      submitted_name: "Alex Chen",
      minutes: 75,
      note: "Set up the stall",
      status: "pending",
      student_id: alex,
      team_ids: [teams.pride],
    });
  });

  it("takes the name from the roster, not from the request", async () => {
    const activity = await createActivity(session.impact);
    const reply = await submit(activity, { name: "Someone Else Entirely" });
    expect(reply.status).toBe(201);
    expect((await entryIn(activity, reply.body.id))?.submitted_name).toBe("Alex Chen");
  });

  it("only accepts a registered member picked by id", async () => {
    const activity = await createActivity(session.impact);
    const message = "Choose your name from the list. If it is missing, ask a mentor to add you.";
    for (const overrides of [
      { student_id: 424242 },
      { student_id: 0 },
      { student_id: "" },
      { student_id: undefined, name: "Free Typed Name" },
    ]) {
      const reply = await submit(activity, overrides);
      expect(reply.status, JSON.stringify(overrides)).toBe(400);
      expect(reply.body.error, JSON.stringify(overrides)).toBe(message);
    }
  });

  it("explains problems in plain words", async () => {
    const activity = await createActivity(session.impact);
    const cases: [Record<string, unknown>, string][] = [
      [{ hours: 0 }, "Hours must be between 0.25 and 24"],
      [{ hours: 25 }, "Hours must be between 0.25 and 24"],
      [{ hours: "" }, "Hours must be between 0.25 and 24"],
      [{ team_ids: [] }, "Choose at least one team"],
      [{ team_ids: [424242] }, "One of the selected teams does not exist"],
      [{ activity_id: 424242 }, "Choose an activity"],
      [{ note: "x".repeat(201) }, "Note must be 0 to 200 characters"],
    ];
    for (const [overrides, message] of cases) {
      const reply = await submit(activity, overrides);
      expect(reply.status, JSON.stringify(overrides)).toBe(400);
      expect(reply.body.error, JSON.stringify(overrides)).toBe(message);
    }
  });

  it("will not log hours against a rejected activity", async () => {
    const activity = await createActivity(session.impact);
    await call(`/api/activities/${String(activity)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "rejected" },
    });
    expect((await submit(activity)).status).toBe(400);

    const open = await call<{ id: number }[]>("/api/public/activities", { token: session.impact });
    expect(open.body.map((a) => a.id)).not.toContain(activity);
  });

  it("limits one address to 20 submissions an hour", async () => {
    const activity = await createActivity(session.impact);
    const ip = freshIp();
    for (let i = 0; i < 20; i++) expect((await submit(activity, {}, ip)).status).toBe(201);

    const blocked = await submit(activity, {}, ip);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("Too many submissions. Try again later.");
    expect((await submit(activity, {}, freshIp())).status).toBe(201);
  });
});

describe("a student looking after their own claims", () => {
  it("only sees claims whose key they hold, newest first", async () => {
    const activity = await createActivity(session.impact);
    const first = await submit(activity, { note: "first" });
    const second = await submit(activity, { note: "second" });
    const other = await submit(activity, { note: "someone else" });

    const mine = await call<OwnEntry[]>("/api/public/mine", {
      token: session.impact,
      method: "POST",
      body: {
        entries: [
          { id: first.body.id, key: first.body.key },
          { id: second.body.id, key: second.body.key },
          { id: other.body.id, key: "not-the-key" },
        ],
      },
    });
    expect(mine.body.map((e) => e.id)).toEqual([second.body.id, first.body.id]);
    expect(mine.body[0]).toMatchObject({
      activity_name: "Library robotics demo",
      team_ids: [teams.pride],
    });
  });

  it("caps the lookup at 50 claims", async () => {
    const reply = await call("/api/public/mine", {
      token: session.impact,
      method: "POST",
      body: { entries: Array.from({ length: 51 }, (_, id) => ({ id, key: "k" })) },
    });
    expect(reply.status).toBe(400);
  });

  it("puts an edited claim back to pending for the mentor to re-check", async () => {
    const activity = await createActivity(session.impact);
    const claim = await submit(activity);
    await call(`/api/hours/${String(claim.body.id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved" },
    });

    const edit = await call(`/api/public/hours/${String(claim.body.id)}`, {
      method: "PATCH",
      ip: freshIp(),
      token: session.impact,
      body: {
        key: claim.body.key,
        activity_id: activity,
        hours: 3,
        team_ids: [teams.bees, teams.pride],
        note: "Corrected",
      },
    });
    expect(edit.status).toBe(200);
    expect(await entryIn(activity, claim.body.id)).toMatchObject({
      minutes: 180,
      note: "Corrected",
      status: "pending",
      team_ids: [teams.bees, teams.pride],
    });
  });

  it("refuses edits and withdrawals without the right key", async () => {
    const activity = await createActivity(session.impact);
    const claim = await submit(activity);
    const path = `/api/public/hours/${String(claim.body.id)}`;

    const edit = await call<{ error: string }>(path, {
      token: session.impact,
      method: "PATCH",
      body: { key: "wrong", activity_id: activity, hours: 2, team_ids: [teams.pride] },
    });
    expect(edit.status).toBe(404);
    expect(edit.body.error).toBe("That record was not found on this device");

    expect(
      (await call(path, { method: "DELETE", token: session.impact, body: { key: "wrong" } }))
        .status,
    ).toBe(404);
    expect(await entryIn(activity, claim.body.id)).toMatchObject({ minutes: 90 });
  });

  it("lets a student withdraw their own claim", async () => {
    const activity = await createActivity(session.impact);
    const claim = await submit(activity);
    const withdrawn = await call(`/api/public/hours/${String(claim.body.id)}`, {
      token: session.impact,
      method: "DELETE",
      body: { key: claim.body.key },
    });
    expect(withdrawn.status).toBe(200);
    expect(await entryIn(activity, claim.body.id)).toBeUndefined();
  });
});

describe("mentors reviewing hours", () => {
  it("keeps the claim on its registered member when approved", async () => {
    const activity = await createActivity(session.impact);
    const claim = await submit(activity);
    await call(`/api/hours/${String(claim.body.id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved" },
    });
    const entry = await entryIn(activity, claim.body.id);
    expect(entry?.student_id).toBe(alex);
    expect(entry?.student_name).toBe("Alex Chen");
  });

  it("can attach the claim to a student the mentor picks", async () => {
    const activity = await createActivity(session.impact);
    const student = await call<{ id: number }>("/api/students", {
      method: "POST",
      token: session.mentor,
      body: { name: "Jordan Pike" },
    });
    const claim = await submit(activity);
    await call(`/api/hours/${String(claim.body.id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved", student_id: student.body.id },
    });
    expect((await entryIn(activity, claim.body.id))?.student_id).toBe(student.body.id);

    const unknown = await call<{ error: string }>(`/api/hours/${String(claim.body.id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved", student_id: 424242 },
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toBe("Student not found");
  });

  it("does not add members when rejecting", async () => {
    const activity = await createActivity(session.impact);
    const claim = await submit(activity);
    await call(`/api/hours/${String(claim.body.id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "rejected" },
    });
    const data = await call<Snapshot>("/api/data", { token: session.impact });
    const names = data.body.students.map((s: Student) => s.name);
    expect(names.filter((n: string) => n === "Alex Chen")).toHaveLength(1);
  });

  it("answers 404 for a claim that does not exist", async () => {
    const reply = await call(`/api/hours/424242/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved" },
    });
    expect(reply.status).toBe(404);
  });
});

describe("the roster behind the name picker", () => {
  it("lists registered members by name with nothing else about them", async () => {
    await registerStudent(session.mentor, "Zed Roster");
    const roster = await call<{ id: number; name: string }[]>("/api/public/students", {
      token: session.impact,
    });
    expect(roster.status).toBe(200);
    expect(roster.body.map((s) => s.name)).toContain("Zed Roster");
    for (const member of roster.body) expect(Object.keys(member).sort()).toEqual(["id", "name"]);
    const names = roster.body.map((s) => s.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
});
