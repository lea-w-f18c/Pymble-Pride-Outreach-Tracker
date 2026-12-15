import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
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

describe("signed out", () => {
  it("shows only the sign-in page and asks the server for nothing", async () => {
    const calls = fakeApi(publicApi);
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Impact team or mentor sign in" }),
    ).toBeTruthy();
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
      expect(
        await screen.findByRole("heading", { name: "Impact team or mentor sign in" }),
        hash,
      ).toBeTruthy();
      cleanup();
    }
    expect(calls).toHaveLength(0);
  });

  it("clears everything from memory and returns to sign-in when the server ends the session", async () => {
    rememberSignIn("old-token", "impact");
    fakeApi({
      ...publicApi,
      "GET /api/data": () => Response.json({ error: "Please sign in" }, { status: 401 }),
    });
    location.hash = "#/sessions";
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Impact team or mentor sign in" }),
    ).toBeTruthy();
    expect(sessionStorage.getItem("outreach-token")).toBeNull();
  });
});

describe("hour claims (signed in)", () => {
  beforeEach(() => {
    rememberSignIn("t0ken", "impact");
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
      },
    ],
    calendar: [],
    tasks: [],
    prints: [],
  };

  it("signs in, shows the staff menu with the pending count, and signs out again", async () => {
    const calls = fakeApi({
      ...publicApi,
      "POST /api/login": () => ({ token: "t0ken", role: "mentor", expires_at: 1 }),
      "GET /api/data": () => snapshot,
      "POST /api/logout": () => ({ ok: true }),
    });
    location.hash = "#/login";
    render(<App />);

    fireEvent.change(await screen.findByLabelText("I am"), { target: { value: "mentor" } });
    fireEvent.input(screen.getByLabelText("Code"), { target: { value: "the-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Sessions" })).toBeTruthy();
    expect(calls.find((c) => c.path === "/api/login")?.body).toEqual({
      role: "mentor",
      code: "the-code",
    });
    expect(screen.getByText("Library visit")).toBeTruthy();
    expect(screen.getByText("Mentor")).toBeTruthy();
    expect(screen.getByTitle("Hour claims").textContent).toContain("1");
    expect(sessionStorage.getItem("outreach-token")).toBe("t0ken");

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { name: "Impact team or mentor sign in" }),
    ).toBeTruthy();
    expect(sessionStorage.getItem("outreach-token")).toBeNull();
    expect(calls.some((c) => c.path === "/api/logout")).toBe(true);
    // The signed-in data is gone from the page, not just hidden.
    expect(screen.queryByText("Library visit")).toBeNull();
    expect(screen.queryByText("Ada Lovelace")).toBeNull();
  });

  it("shows a wrong code as a message and stays on the sign-in screen", async () => {
    fakeApi({
      ...publicApi,
      "POST /api/login": () => Response.json({ error: "That code is not right" }, { status: 401 }),
    });
    location.hash = "#/login";
    render(<App />);
    fireEvent.input(await screen.findByLabelText("Code"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("That code is not right");
    });
    expect(screen.getByRole("heading", { name: "Impact team or mentor sign in" })).toBeTruthy();
  });

  it("lets a mentor approve a waiting claim", async () => {
    rememberSignIn("t0ken", "mentor");
    const calls = fakeApi({
      ...publicApi,
      "GET /api/data": () => snapshot,
      "POST /api/hours/41/review": () => ({ ok: true }),
    });
    location.hash = "#/claims";
    render(<App />);

    expect(await screen.findByText("Ada Lovelace")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      expect(calls.some((c) => c.path === "/api/hours/41/review")).toBe(true);
    });
    expect(calls.find((c) => c.path === "/api/hours/41/review")?.body).toEqual({
      status: "approved",
    });
  });
});
