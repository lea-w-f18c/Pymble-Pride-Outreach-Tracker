import { beforeAll, describe, expect, it } from "vitest";
import type { Stats } from "../src/shared/types";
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
let ipCounter = 0;
const freshIp = () => `10.3.0.${String((ipCounter += 1))}`;

beforeAll(async () => {
  session = await signInBoth();
  teams = await seededTeamIds();
});

const stats = async () => (await call<Stats>("/api/stats", { token: session.impact })).body;
const teamRow = (s: Stats, teamId: number) => s.team_ranking.find((t) => t.team_id === teamId);

async function claim(activityId: number, hours: number, teamIds: number[], name = "Riley Shaw") {
  const reply = await call<{ id: number }>("/api/public/hours", {
    method: "POST",
    ip: freshIp(),
    token: session.impact,
    body: {
      activity_id: activityId,
      student_id: await registerStudent(session.mentor, name),
      hours,
      team_ids: teamIds,
    },
  });
  return reply.body.id;
}

const review = (path: string, status: string) =>
  call(path, { method: "POST", token: session.mentor, body: { status } });

describe("statistics only count approved work", () => {
  it("ignores pending and rejected activities and hours", async () => {
    const before = await stats();

    const pending = await createActivity(session.impact, { people_reached: 100 });
    await claim(pending, 4, [teams.pride]);

    const rejected = await createActivity(session.impact, { people_reached: 100 });
    await review(`/api/activities/${String(rejected)}/review`, "rejected");

    const after = await stats();
    expect(after.totals.activities).toBe(before.totals.activities);
    expect(after.totals.hours).toBe(before.totals.hours);
    expect(after.totals.people_reached).toBe(before.totals.people_reached);
    expect(after.totals.pending_activities).toBe(before.totals.pending_activities + 1);
    expect(after.totals.pending_hours).toBe(before.totals.pending_hours + 1);
  });

  it("needs both the activity and the hours to be approved", async () => {
    const before = await stats();
    const activity = await createActivity(session.impact, { people_reached: 30 });
    const entry = await claim(activity, 2, [teams.pride]);

    await review(`/api/hours/${String(entry)}/review`, "approved");
    expect((await stats()).totals.hours).toBe(before.totals.hours);

    await review(`/api/activities/${String(activity)}/review`, "approved");
    const after = await stats();
    expect(after.totals.hours).toBe(before.totals.hours + 2);
    expect(after.totals.activities).toBe(before.totals.activities + 1);
    expect(after.totals.people_reached).toBe(before.totals.people_reached + 30);
  });
});

describe("hours shared between teams", () => {
  it("counts a claim for every team it names, but only once overall", async () => {
    const before = await stats();
    const activity = await createActivity(session.impact, {
      team_ids: [teams.pride, teams.bees],
      people_reached: 10,
      other_teams_helped: 1,
    });
    const entry = await claim(activity, 1.5, [teams.pride, teams.bees]);
    await review(`/api/hours/${String(entry)}/review`, "approved");
    await review(`/api/activities/${String(activity)}/review`, "approved");

    const after = await stats();
    for (const id of [teams.pride, teams.bees]) {
      expect(teamRow(after, id)?.hours).toBe((teamRow(before, id)?.hours ?? 0) + 1.5);
      expect(teamRow(after, id)?.activities).toBe((teamRow(before, id)?.activities ?? 0) + 1);
      expect(teamRow(after, id)?.teams_helped).toBe((teamRow(before, id)?.teams_helped ?? 0) + 1);
    }
    expect(after.totals.hours).toBe(before.totals.hours + 1.5);
  });

  it("only credits the team the student picked", async () => {
    const before = await stats();
    const activity = await createActivity(session.impact, { team_ids: [teams.pride, teams.bees] });
    const entry = await claim(activity, 2, [teams.bees]);
    await review(`/api/hours/${String(entry)}/review`, "approved");
    await review(`/api/activities/${String(activity)}/review`, "approved");

    const after = await stats();
    expect(teamRow(after, teams.bees)?.hours).toBe((teamRow(before, teams.bees)?.hours ?? 0) + 2);
    expect(teamRow(after, teams.pride)?.hours).toBe(teamRow(before, teams.pride)?.hours);
  });
});

describe("rankings and breakdowns", () => {
  it("ranks teams by hours, then activities, and shares a rank on a tie", async () => {
    const ranking = (await stats()).team_ranking;
    expect(ranking.map((t) => t.rank)[0]).toBe(1);
    for (let i = 1; i < ranking.length; i++) {
      const [prev, cur] = [ranking[i - 1], ranking[i]];
      if (!prev || !cur) throw new Error("ranking has a gap");
      expect(prev.hours).toBeGreaterThanOrEqual(cur.hours);
      const same =
        prev.hours === cur.hours &&
        prev.activities === cur.activities &&
        prev.people_reached === cur.people_reached &&
        prev.teams_helped === cur.teams_helped;
      expect(cur.rank).toBe(same ? prev.rank : i + 1);
    }
  });

  it("breaks hours down by month, type and student", async () => {
    const activity = await createActivity(session.impact, {
      type: "Mentoring",
      date: "2026-07-15",
    });
    const entry = await claim(activity, 2.5, [teams.pride], "Taylor Quinn");
    await review(`/api/hours/${String(entry)}/review`, "approved");
    await review(`/api/activities/${String(activity)}/review`, "approved");

    const after = await stats();
    expect(after.by_month.find((m) => m.month === "2026-07")?.hours).toBeGreaterThanOrEqual(2.5);
    expect(after.by_type.find((t) => t.type === "Mentoring")?.hours).toBeGreaterThanOrEqual(2.5);
    expect(after.top_students.find((s) => s.name === "Taylor Quinn")).toMatchObject({
      hours: 2.5,
      activities: 1,
    });
  });

  it("removes a student's hours when the student is deleted", async () => {
    const activity = await createActivity(session.impact);
    const entry = await claim(activity, 1, [teams.pride], "Erase Me");
    await review(`/api/hours/${String(entry)}/review`, "approved");
    await review(`/api/activities/${String(activity)}/review`, "approved");
    const before = await stats();
    const student = before.top_students.find((s) => s.name === "Erase Me");
    expect(student).toBeDefined();

    await call(`/api/students/${String(student?.student_id)}`, {
      method: "DELETE",
      token: session.mentor,
    });
    const after = await stats();
    expect(after.totals.hours).toBe(before.totals.hours - 1);
    expect(after.top_students.find((s) => s.name === "Erase Me")).toBeUndefined();
  });
});
