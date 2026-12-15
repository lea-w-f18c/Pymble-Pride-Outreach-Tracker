import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Activity, HourEntry } from "../../src/shared/types";
import { buildMonth, shiftMonth } from "./calendar";
import { activitySearchText, minutesByStudent, sessionsForTeam, studentTotals } from "./derive";
import { formatHours, formatKilobytes, formatNumber, isoDate, teamLabel, today } from "./format";
import { loadClaimKeys, rememberClaim, saveClaimKeys } from "./myClaims";

const entry = (over: Partial<HourEntry>): HourEntry => ({
  id: 1,
  activity_id: 1,
  student_id: 1,
  student_name: "Ada",
  submitted_name: "ada l",
  minutes: 60,
  note: null,
  status: "approved",
  submitted_at: "2026-12-01",
  team_ids: [1],
  ...over,
});

const activity = (over: Partial<Activity>): Activity => ({
  id: 1,
  name: "Demo",
  type: "Event",
  date: "2026-12-01",
  people_reached: 10,
  other_teams_helped: 0,
  location_text: null,
  group_id: null,
  pinned: false,
  description: "",
  status: "approved",
  comment: null,
  team_ids: [1],
  helped_team_ids: [],
  entries: [],
  approved_minutes: 0,
  pending_entries: 0,
  evidence: [],
  ...over,
});

describe("format", () => {
  it("shows minutes as hours to two decimals", () => {
    expect(formatHours(90)).toBe("1.5");
    expect(formatHours(100)).toBe("1.67");
    expect(formatHours(0)).toBe("0");
  });

  it("formats counts, sizes and dates", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(null)).toBe("0");
    expect(formatKilobytes(10)).toBe("1 KB");
    expect(formatKilobytes(2048)).toBe("2 KB");
    expect(isoDate(2026, 0, 5)).toBe("2026-01-05");
  });

  it("uses the local calendar day, not UTC", () => {
    // 11pm on 14 Dec in a timezone ahead of UTC is still the 14th locally
    expect(today(new Date(2026, 11, 14, 23, 30))).toBe("2026-12-14");
  });

  it("labels teams and copes with a team that was removed", () => {
    const teams = [{ id: 1, program: "FRC", number: "6510", name: "Pride" }] as const;
    expect(teamLabel(teams, 1)).toBe("FRC 6510");
    expect(teamLabel(teams, 99)).toBe("?");
  });
});

describe("calendar", () => {
  it("places the 1st under the right weekday and counts the days", () => {
    // 1 December 2026 is a Tuesday: two blanks after Sunday and Monday
    const december = buildMonth(2026, 11);
    expect(december.leadingBlanks).toBe(2);
    expect(december.days).toHaveLength(31);
    expect(december.days[0]).toBe("2026-12-01");
    expect(buildMonth(2028, 1).days).toHaveLength(29);
  });

  it("rolls the year over in both directions", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 5, 0)).toEqual({ year: 2026, month: 5 });
    expect(shiftMonth(2026, 0, -13)).toEqual({ year: 2024, month: 11 });
  });
});

describe("derived figures", () => {
  it("totals approved hours per student, counting only approved sessions", () => {
    const totals = studentTotals([
      activity({
        entries: [
          entry({ id: 1, minutes: 60 }),
          entry({ id: 2, minutes: 30 }),
          entry({ id: 3, minutes: 500, status: "pending" }),
          entry({ id: 4, minutes: 500, student_id: null }),
        ],
      }),
      activity({ id: 2, status: "pending", entries: [entry({ id: 5, minutes: 999 })] }),
    ]);
    expect(totals.get(1)).toEqual({ minutes: 90, entries: 2 });
    expect(totals.size).toBe(1);
  });

  it("finds a team's hours only from entries that name that team", () => {
    const sessions = sessionsForTeam(
      [
        activity({
          entries: [
            entry({ minutes: 60, team_ids: [1, 2] }),
            entry({ id: 2, minutes: 30, team_ids: [2] }),
          ],
        }),
        activity({ id: 2, team_ids: [2] }),
        activity({ id: 3, status: "rejected", team_ids: [1] }),
      ],
      1,
    );
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.minutes).toBe(60);
  });

  it("groups a session's approved minutes by person", () => {
    expect(
      minutesByStudent(
        activity({
          entries: [
            entry({ minutes: 60 }),
            entry({ id: 2, minutes: 15 }),
            entry({
              id: 3,
              student_id: null,
              student_name: null,
              submitted_name: "Bo",
              minutes: 20,
            }),
            entry({ id: 4, minutes: 99, status: "rejected" }),
          ],
        }),
      ),
    ).toEqual([
      ["Ada", 75],
      ["Bo", 20],
    ]);
  });

  it("searches names, types, dates, students and evidence titles", () => {
    const text = activitySearchText(
      activity({
        name: "Library Visit",
        entries: [entry({ student_name: "Grace" })],
        evidence: [
          {
            id: 1,
            activity_id: 1,
            kind: "Photo",
            title: "Group Photo",
            filename: "a.jpg",
            mime: "image/jpeg",
            size_bytes: 1,
            created_at: "",
          },
        ],
      }),
    );
    for (const word of ["library visit", "event", "2026-12-01", "grace", "group photo"]) {
      expect(text).toContain(word);
    }
  });
});

describe("this device's own claims", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("remembers claim keys between visits", () => {
    expect(loadClaimKeys()).toEqual([]);
    rememberClaim({ id: 1, key: "a" });
    rememberClaim({ id: 2, key: "b" });
    expect(loadClaimKeys()).toEqual([
      { id: 1, key: "a" },
      { id: 2, key: "b" },
    ]);
  });

  it("keeps only the newest 200", () => {
    saveClaimKeys(Array.from({ length: 250 }, (_, id) => ({ id, key: "k" })));
    const kept = loadClaimKeys();
    expect(kept).toHaveLength(200);
    expect(kept[0]?.id).toBe(50);
  });

  it("ignores damaged storage instead of crashing", () => {
    localStorage.setItem("outreach-mine", "{not json");
    expect(loadClaimKeys()).toEqual([]);
    localStorage.setItem("outreach-mine", JSON.stringify([{ id: "x" }, { id: 3, key: "ok" }, 7]));
    expect(loadClaimKeys()).toEqual([{ id: 3, key: "ok" }]);
  });

  it("carries on when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadClaimKeys()).toEqual([]);
    expect(() => {
      rememberClaim({ id: 1, key: "a" });
    }).not.toThrow();
  });
});
