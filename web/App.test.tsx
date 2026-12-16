import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { Role } from "../src/shared/constants";
import { forgetSignIn, rememberSignIn } from "./state/session";

/** A tiny fake of the Worker API, so whole screens can be driven without a server. */
function fakeApi(handlers: Record<string, (init: RequestInit) => unknown>) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      calls.push({
        path: input,
        method,
        body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      });
      const handler = handlers[`${method} ${input}`];
      if (!handler)
        return Promise.resolve(
          Response.json({ error: `no fake for ${method} ${input}` }, { status: 404 }),
        );
      const result = handler(init);
      if (result instanceof Response) return Promise.resolve(result);
      return Promise.resolve(Response.json(result));
    }),
  );
  return calls;
}

const publicApi = {
  "GET /api/public/activities": () => [
    { id: 7, name: "Library visit", type: "Event", date: "2026-12-01" },
  ],
  "GET /api/public/teams": () => [
    { id: 1, program: "FRC", number: "6510", name: "Pymble Pride" },
    { id: 2, program: "FTC", number: "23636", name: "Pymble Bees" },
  ],
  "GET /api/public/students": () => [
    { id: 5, name: "Ada Lovelace" },
    { id: 6, name: "Alan Turing" },
  ],
  "GET /api/config": () => ({ map_enabled: false }),
  "GET /api/data": () => ({
    role: "impact",
    teams: [],
    students: [],
    helped_teams: [],
    activities: [],
    groups: [],
    calendar: [],
    tasks: [],
    prints: [],
  }),
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  forgetSignIn();
  location.hash = "";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Pretends this browser already signed in, as the sign-in screen would have. */
function signInAs(token: string, role: Role, adminLevel = 0): void {
  rememberSignIn({
    token,
    role,
    username: role + "-user",
    admin_level: adminLevel,
    student_id: role === "student" ? 7 : null,
    expires_at: 1,
  });
}

describe("signed out", () => {
  it("shows only the sign-in page and asks the server for nothing", async () => {
    const calls = fakeApi(publicApi);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    // No menu, no data, no way to see another screen.
    expect(screen.queryByRole("button", { name: /Sessions|Log my hours|Sign out/ })).toBeNull();
    expect(screen.queryByTitle("Hour claims")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("shows the sign-in page whatever address is typed in", async () => {
    const calls = fakeApi(publicApi);
    for (const hash of ["#/sessions", "#/claim", "#/mine", "#/summary", "#/claims/1", "#/nope"]) {
      location.hash = hash;
      render(<App />);
      expect(await screen.findByRole("heading", { name: "Sign in" }), hash).toBeTruthy();
      cleanup();
    }
    expect(calls).toHaveLength(0);
  });

  it("clears everything from memory and returns to sign-in when the server ends the session", async () => {
    signInAs("old-token", "impact");
    fakeApi({
      ...publicApi,
      "GET /api/data": () => Response.json({ error: "Please sign in" }, { status: 401 }),
    });
    location.hash = "#/sessions";
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(sessionStorage.getItem("outreach-token")).toBeNull();
  });
});

describe("hour claims (signed in)", () => {
  beforeEach(() => {
    signInAs("t0ken", "impact");
    location.hash = "#/claim";
  });

  it("opens Log my hours with the activities and teams from the server", async () => {
    fakeApi(publicApi);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Log my hours" })).toBeTruthy();
    expect(screen.getByText("2026-12-01: Library visit")).toBeTruthy();
    expect(screen.getByLabelText(/Pymble Bees/)).toBeTruthy();
    expect(screen.getByText("Impact team")).toBeTruthy();
  });

  it("sends a claim, remembers its key on this device and clears the form", async () => {
    const calls = fakeApi({
      ...publicApi,
      "POST /api/public/hours": () => ({ ok: true, id: 41, key: "secret-key" }),
    });
    render(<App />);
    await screen.findByRole("heading", { name: "Log my hours" });

    fireEvent.input(screen.getByLabelText("Your name"), { target: { value: "ada" } });
    fireEvent.mouseDown(await screen.findByRole("option", { name: "Ada Lovelace" }));
    fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "30" } });
    fireEvent.click(screen.getByLabelText(/Pymble Pride/));
    fireEvent.click(screen.getByRole("button", { name: "Send for approval" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/Sent\. A mentor will check it/);
    });
    const sent = calls.find((c) => c.path === "/api/public/hours");
    expect(sent?.body).toEqual({
      activity_id: 7,
      student_id: 5,
      hours: 1.5,
      team_ids: [1],
      note: "",
    });
    expect(JSON.parse(localStorage.getItem("outreach-mine") ?? "[]")).toEqual([
      { id: 41, key: "secret-key" },
    ]);
    expect(screen.getByLabelText<HTMLInputElement>("Your name").value).toBe("");
  });

  it("will not send a claim until a name is picked from the list", async () => {
    const calls = fakeApi(publicApi);
    render(<App />);
    await screen.findByRole("heading", { name: "Log my hours" });
    fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "1" } });
    fireEvent.click(screen.getByLabelText(/Pymble Pride/));
    fireEvent.input(screen.getByLabelText("Your name"), { target: { value: "Not A Member" } });
    fireEvent.click(screen.getByRole("button", { name: "Send for approval" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("Pick your name from the list.");
    });
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("refuses to send a claim with no time and says why", async () => {
    const calls = fakeApi(publicApi);
    render(<App />);
    await screen.findByRole("heading", { name: "Log my hours" });
    fireEvent.click(screen.getByRole("button", { name: "Send for approval" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("Enter how long you spent.");
    });
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("shows the server's own message when a claim is refused", async () => {
    fakeApi({
      ...publicApi,
      "POST /api/public/hours": () =>
        Response.json({ error: "Choose at least one team" }, { status: 400 }),
    });
    render(<App />);
    await screen.findByRole("heading", { name: "Log my hours" });
    fireEvent.input(screen.getByLabelText("Your name"), { target: { value: "ada" } });
    fireEvent.mouseDown(await screen.findByRole("option", { name: "Ada Lovelace" }));
    fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Send for approval" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("Choose at least one team");
    });
  });

  it("lists this device's claims and lets the student withdraw one", async () => {
    localStorage.setItem("outreach-mine", JSON.stringify([{ id: 41, key: "secret-key" }]));
    let remaining = [
      {
        id: 41,
        activity_id: 7,
        activity_name: "Library visit",
        activity_date: "2026-12-01",
        minutes: 90,
        note: "Set up",
        status: "pending",
        team_ids: [1],
      },
    ];
    const calls = fakeApi({
      ...publicApi,
      "POST /api/public/mine": () => remaining,
      "DELETE /api/public/hours/41": () => {
        remaining = [];
        return { ok: true };
      },
    });
    vi.stubGlobal("confirm", () => true);
    location.hash = "#/mine";
    render(<App />);

    expect(await screen.findByText("Library visit")).toBeTruthy();
    expect(screen.getByText(/1\.5 h/)).toBeTruthy();
    expect(screen.getByText("Pending")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText(/Nothing yet/)).toBeTruthy();
    expect(calls.find((c) => c.method === "DELETE")?.body).toEqual({ key: "secret-key" });
  });
});

describe("staff sign-in", () => {
  const snapshot = {
    role: "mentor",
    teams: [{ id: 1, program: "FRC", number: "6510", name: "Pymble Pride" }],
    students: [],
    helped_teams: [],
    activities: [
      {
        id: 7,
        name: "Library visit",
        type: "Event",
        date: "2026-12-01",
        people_reached: 40,
        other_teams_helped: 2,
        location_text: null,
        status: "pending",
        comment: null,
        team_ids: [1],
        helped_team_ids: [],
        entries: [
          {
            id: 41,
            activity_id: 7,
            student_id: null,
            student_name: null,
            submitted_name: "Ada Lovelace",
            minutes: 90,
            note: null,
            status: "pending",
            submitted_at: "2026-12-02",
            team_ids: [1],
          },
        ],
        approved_minutes: 0,
        pending_entries: 1,
        evidence: [],
        group_id: null,
        pinned: false,
      },
    ],
    groups: [],
    calendar: [],
    tasks: [],
    prints: [],
  };

  it("signs in, shows the staff menu with the pending count, and signs out again", async () => {
    const calls = fakeApi({
      ...publicApi,
      "POST /api/login": () => ({
        token: "t0ken",
        role: "mentor",
        username: "pat",
        admin_level: 2,
        student_id: null,
        expires_at: 1,
      }),
      "GET /api/data": () => snapshot,
      "POST /api/logout": () => ({ ok: true }),
    });
    location.hash = "#/login";
    render(<App />);

    fireEvent.input(await screen.findByLabelText("Username"), { target: { value: "pat" } });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "the-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Sessions" })).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/login")?.body).toEqual({
      username: "pat",
      password: "the-password",
    });
    expect(screen.getByText("Library visit")).toBeTruthy();
    expect(screen.getByText("pat")).toBeTruthy();
    expect(screen.getByText(/Super admin/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accounts" })).toBeTruthy();
    expect(screen.getByTitle("Hour claims").textContent).toContain("1");
    expect(sessionStorage.getItem("outreach-token")).toBe("t0ken");

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(sessionStorage.getItem("outreach-token")).toBeNull();
    expect(calls.some((c) => c.path === "/api/logout")).toBe(true);
    // The signed-in data is gone from the page, not just hidden.
    expect(screen.queryByText("Library visit")).toBeNull();
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
  });

  it("shows a wrong password as a message and stays on the sign-in screen", async () => {
    fakeApi({
      ...publicApi,
      "POST /api/login": () =>
        Response.json({ error: "That username or password is not right" }, { status: 401 }),
    });
    location.hash = "#/login";
    render(<App />);
    fireEvent.input(await screen.findByLabelText("Username"), { target: { value: "pat" } });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("That username or password is not right");
    });
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("lets a mentor approve a waiting claim", async () => {
    signInAs("t0ken", "mentor");
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": () => snapshot,
      "POST /api/hours/41/review": () => ({ ok: true }),
    });
    location.hash = "#/claims";
    render(<App />);

    expect(await screen.findByText("Ada Lovelace")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Approve Ada Lovelace" }));
    await waitFor(() => {
      expect(calls.some((c) => c.path === "/api/hours/41/review")).toBe(true);
    });
    expect(calls.find((c) => c.path === "/api/hours/41/review")?.body).toEqual({
      status: "approved",
    });
  });
});

describe("student portal", () => {
  const forbiddenForStudents = ["/api/data", "/api/config", "/api/stats"];

  it("signs in as a student and shows only the hour screens", async () => {
    const calls = fakeApi({
      ...publicApi,
      "POST /api/login": () => ({
        token: "s0ken",
        role: "student",
        username: "alex",
        admin_level: 0,
        student_id: 7,
        expires_at: 1,
      }),
    });
    render(<App />);
    fireEvent.input(await screen.findByLabelText("Username"), { target: { value: "alex" } });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "class-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Log my hours" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "My hours" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sessions|Students|Projects|Map/ })).toBeNull();
    expect(screen.getByText("alex", { selector: "b" })).toBeTruthy();
    expect(calls.filter((c) => forbiddenForStudents.includes(c.path))).toEqual([]);
  });

  it("keeps a student in the portal whatever address is typed", async () => {
    signInAs("s0ken", "student");
    const calls = fakeApi(publicApi);
    for (const hash of ["#/sessions", "#/students", "#/claims", "#/login"]) {
      location.hash = hash;
      render(<App />);
      expect(await screen.findByRole("heading", { name: "Log my hours" }), hash).toBeTruthy();
      cleanup();
    }
    expect(calls.filter((c) => forbiddenForStudents.includes(c.path))).toEqual([]);
  });
});

describe("projects page", () => {
  const session = (id: number, name: string, group_id: number | null, pinned: boolean) => ({
    id,
    name,
    type: "Event",
    date: "2026-12-01",
    people_reached: 1,
    other_teams_helped: 0,
    location_text: null,
    status: "approved",
    comment: null,
    team_ids: [],
    helped_team_ids: [],
    entries: [],
    approved_minutes: 60,
    pending_entries: 0,
    evidence: [],
    group_id,
    pinned,
  });
  const data = () => ({
    role: "impact",
    teams: [],
    students: [],
    helped_teams: [],
    activities: [
      session(1, "Loose visit", null, false),
      session(2, "Grouped workshop", 9, false),
      session(3, "Starred fair", 9, true),
    ],
    groups: [{ id: 9, name: "Primary schools", pinned: false, description: "" }],
    calendar: [],
    tasks: [],
    prints: [],
  });

  it("lists pinned sessions first, then groups, then the rest, and can pin and group", async () => {
    signInAs("t0ken", "impact");
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": data,
      "PATCH /api/activities/1/organise": () => ({ ok: true }),
      "PATCH /api/groups/9": () => ({ ok: true }),
    });
    location.hash = "#/projects";
    render(<App />);

    const region = (name: string) => screen.findByRole("region", { name });
    expect((await region("Pinned sessions")).textContent).toContain("Starred fair");
    const group = await region("Primary schools");
    expect(group.textContent).not.toContain("Grouped workshop"); // closed until opened
    fireEvent.click(screen.getByRole("button", { name: "Show sessions" }));
    expect((await region("Primary schools")).textContent).toContain("Grouped workshop");
    expect((await region("Primary schools")).textContent).not.toContain("Starred fair");
    expect((await region("Primary schools")).textContent).toContain("2 sessions");
    expect((await region("Not in a group")).textContent).toContain("Loose visit");

    fireEvent.click(screen.getByRole("button", { name: "Pin Loose visit" }));
    await waitFor(() => {
      expect(calls.find((c) => c.path === "/api/activities/1/organise")?.body).toEqual({
        pinned: true,
      });
    });
    fireEvent.click(screen.getByRole("button", { name: "Pin Primary schools" }));
    await waitFor(() => {
      expect(calls.find((c) => c.path === "/api/groups/9")?.body).toEqual({ pinned: true });
    });
  });
});

describe("accounts screen", () => {
  const people = [
    {
      id: 1,
      username: "boss",
      role: "mentor",
      admin_level: 2,
      student_id: null,
      student_name: null,
      manageable: false,
    },
    {
      id: 2,
      username: "helper",
      role: "mentor",
      admin_level: 1,
      student_id: null,
      student_name: null,
      manageable: true,
    },
    {
      id: 3,
      username: "ada",
      role: "student",
      admin_level: 0,
      student_id: 5,
      student_name: "Ada Lovelace",
      manageable: true,
    },
  ];
  const emptySnapshot = {
    role: "mentor",
    teams: [],
    students: [],
    helped_teams: [],
    activities: [],
    groups: [],
    calendar: [],
    tasks: [],
    prints: [],
  };

  it("lists everyone, with a pen only on the accounts that can be changed", async () => {
    signInAs("t0ken", "mentor", 2);
    fakeApi({ ...publicApi, "GET /api/data": () => emptySnapshot, "GET /api/users": () => people });
    location.hash = "#/accounts";
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Accounts" })).toBeTruthy();
    expect(await screen.findByText("helper")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit helper" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit ada" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit boss" })).toBeNull();
    // Nothing is edited inside the table itself.
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByLabelText("New password for ada")).toBeNull();
  });

  it("edits an account in a dialog, including the username, sending only what changed", async () => {
    signInAs("t0ken", "mentor", 2);
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": () => emptySnapshot,
      "GET /api/users": () => people,
      "PATCH /api/users/3": () => ({ ok: true }),
    });
    location.hash = "#/accounts";
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit ada" }));

    const dialog = await screen.findByRole("dialog", { name: "Edit ada" });
    const username = within(dialog).getByLabelText<HTMLInputElement>("Username");
    expect(username.value).toBe("ada");
    fireEvent.input(username, { target: { value: "ada-l" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(calls.find((c) => c.path === "/api/users/3")?.body).toEqual({ username: "ada-l" });
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("keeps the dialog open and shows the message when the username is taken", async () => {
    signInAs("t0ken", "mentor", 2);
    fakeApi({
      ...publicApi,
      "GET /api/data": () => emptySnapshot,
      "GET /api/users": () => people,
      "PATCH /api/users/3": () =>
        Response.json({ error: "That username is already taken" }, { status: 409 }),
    });
    location.hash = "#/accounts";
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit ada" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText("Username"), { target: { value: "helper" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("That username is already taken");
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes the edit dialog with Escape or the close button, but not by clicking outside", async () => {
    signInAs("t0ken", "mentor", 2);
    fakeApi({ ...publicApi, "GET /api/data": () => emptySnapshot, "GET /api/users": () => people });
    location.hash = "#/accounts";
    render(<App />);
    const pen = await screen.findByRole("button", { name: "Edit ada" });
    pen.focus(); // a real click focuses the button first
    fireEvent.click(pen);
    await screen.findByRole("dialog");

    const backdrop = document.querySelector(".dialog-backdrop");
    if (!backdrop) throw new Error("no backdrop");
    fireEvent.click(backdrop);
    expect(screen.getByRole("dialog")).toBeTruthy();

    expect(document.body.classList.contains("dialog-open")).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // The page can scroll again, and focus is back on the pen that opened it.
    expect(document.body.classList.contains("dialog-open")).toBe(false);
    expect(document.activeElement).toBe(pen);

    fireEvent.click(screen.getByRole("button", { name: "Edit ada" }));
    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("hides Accounts from people who are not admins, even by address", async () => {
    signInAs("t0ken", "mentor", 0);
    const calls = fakeApi({ ...publicApi, "GET /api/data": () => emptySnapshot });
    location.hash = "#/accounts";
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Sessions" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Accounts" })).toBeNull();
    expect(calls.some((c) => c.path === "/api/users")).toBe(false);
  });
});

describe("list screens use the shared table", () => {
  const entry = (id: number, name: string, minutes: number) => ({
    id,
    activity_id: 7,
    student_id: null,
    student_name: null,
    submitted_name: name,
    minutes,
    note: null,
    status: "pending",
    submitted_at: "2026-12-02",
    team_ids: [1],
  });
  const data = {
    role: "mentor",
    teams: [
      { id: 1, program: "FRC", number: "6510", name: "Pymble Pride" },
      { id: 2, program: "FTC", number: "23636", name: "Pymble Bees" },
    ],
    students: [
      { id: 5, name: "Zed Zebra" },
      { id: 6, name: "Ada Lovelace" },
    ],
    helped_teams: [
      {
        id: 9,
        program: "FRC",
        number: "254",
        name: "The Cheesy Poofs",
        location_text: null,
        lat: null,
        lng: null,
      },
    ],
    activities: [
      {
        id: 7,
        name: "Library visit",
        type: "Event",
        date: "2026-12-01",
        people_reached: 40,
        other_teams_helped: 2,
        location_text: null,
        status: "approved",
        comment: null,
        team_ids: [1],
        helped_team_ids: [],
        entries: [entry(41, "Zed Zebra", 30), entry(42, "Ada Lovelace", 120)],
        approved_minutes: 0,
        pending_entries: 2,
        evidence: [],
        group_id: null,
        pinned: false,
      },
    ],
    groups: [],
    calendar: [],
    tasks: [],
    prints: [],
  };
  const rowNames = () =>
    screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[0]?.textContent);

  it("lists students in a sortable table and removes one with the trash button", async () => {
    signInAs("t0ken", "mentor");
    vi.stubGlobal("confirm", () => true);
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": () => data,
      "DELETE /api/students/5": () => ({ ok: true }),
    });
    location.hash = "#/students";
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Students" })).toBeTruthy();
    await screen.findByText("Zed Zebra");
    expect(rowNames()).toEqual(["Ada Lovelace", "Zed Zebra"]); // starts sorted by name
    fireEvent.click(screen.getByRole("button", { name: /Hours/ }));
    expect(rowNames()).toEqual(["Zed Zebra", "Ada Lovelace"]); // no approved hours: a tie, so the original order
    fireEvent.click(screen.getByRole("button", { name: "Remove Zed Zebra" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/students/5")).toBe(true);
    });
  });

  it("shows no remove buttons to someone who is not a mentor", async () => {
    signInAs("t0ken", "impact");
    fakeApi({ ...publicApi, "GET /api/data": () => data });
    location.hash = "#/students";
    render(<App />);
    await screen.findByText("Zed Zebra");
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("reviews a claim in a dialog, choosing the member and rejecting it", async () => {
    signInAs("t0ken", "mentor");
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": () => data,
      "POST /api/hours/42/review": () => ({ ok: true }),
    });
    location.hash = "#/claims";
    render(<App />);
    await screen.findByRole("heading", { name: "Hour claims" });
    await screen.findByText("Ada Lovelace", { selector: "b" });
    fireEvent.click(screen.getByRole("button", { name: "Review Ada Lovelace" }));
    const dialog = await screen.findByRole("dialog", { name: "Claim from Ada Lovelace" });
    fireEvent.change(within(dialog).getByLabelText("Count the hours for"), {
      target: { value: "5" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject" }));
    await waitFor(() => {
      expect(calls.find((c) => c.path === "/api/hours/42/review")?.body).toEqual({
        status: "rejected",
        student_id: 5,
      });
    });
  });

  it("sets the place for a helped team in a dialog", async () => {
    signInAs("t0ken", "mentor");
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": () => data,
      "PATCH /api/helped-teams/9": () => ({ ok: true }),
    });
    location.hash = "#/teams";
    render(<App />);
    await screen.findByRole("heading", { name: "Teams" });
    await screen.findByText("The Cheesy Poofs");
    fireEvent.click(screen.getByRole("button", { name: "Set the place for The Cheesy Poofs" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText("City, state, country"), {
      target: { value: "Sacramento, USA" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save place" }));
    await waitFor(() => {
      expect(calls.some((c) => c.path === "/api/helped-teams/9")).toBe(true);
    });
    expect(calls.find((c) => c.path === "/api/helped-teams/9")?.body).toMatchObject({
      location_text: "Sacramento, USA",
    });
  });
});
