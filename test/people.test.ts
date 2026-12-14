import { beforeAll, describe, expect, it } from "vitest";
import type { Snapshot } from "../src/shared/types";
import { call, signInBoth, type Session } from "./helpers";

let session: Session;

beforeAll(async () => {
  session = await signInBoth();
});

const snapshot = async () => (await call<Snapshot>("/api/data", { token: session.mentor })).body;
const post = (path: string, body: unknown) =>
  call<{ id: number; error?: string; geocoded?: boolean }>(path, {
    method: "POST",
    token: session.mentor,
    body,
  });

describe("students", () => {
  it("adds a student and treats names as the same regardless of case", async () => {
    const created = await post("/api/students", { name: "Casey Nguyen" });
    expect(created.status).toBe(201);
    expect((await snapshot()).students.map((s) => s.name)).toContain("Casey Nguyen");

    const again = await post("/api/students", { name: "casey NGUYEN" });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("That student is already listed");
  });

  it("rejects a name that is too short and deletes by id", async () => {
    expect((await post("/api/students", { name: "J" })).body.error).toBe(
      "Name must be 2 to 80 characters",
    );
    const { body } = await post("/api/students", { name: "Delete Me Soon" });
    await call(`/api/students/${String(body.id)}`, { method: "DELETE", token: session.mentor });
    expect((await snapshot()).students.map((s) => s.id)).not.toContain(body.id);
  });
});

describe("our teams", () => {
  it("adds a team once per program and number", async () => {
    const created = await post("/api/teams", {
      program: "FLL",
      number: "77",
      name: "Little Pride",
    });
    expect(created.status).toBe(201);
    expect((await snapshot()).teams).toContainEqual({
      id: created.body.id,
      program: "FLL",
      number: "77",
      name: "Little Pride",
    });

    const duplicate = await post("/api/teams", { program: "FLL", number: "77", name: "Copycat" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe("That team is already listed");
  });

  it("checks the program", async () => {
    const reply = await post("/api/teams", { program: "NASCAR", number: "1", name: "Fast" });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toBe("Program must be FRC, FTC, FLL, FGC or Other");
  });
});

describe("teams we have helped", () => {
  it("adds, edits and removes a helped team without map coordinates when maps are off", async () => {
    const created = await post("/api/helped-teams", {
      program: "FTC",
      number: "9001",
      name: "Northside Bots",
      location_text: "Chatswood",
      contact_email: "coach@example.com",
    });
    expect(created.status).toBe(201);
    expect(created.body.geocoded).toBe(false);
    const id = created.body.id;

    expect((await snapshot()).helped_teams.find((t) => t.id === id)).toMatchObject({
      name: "Northside Bots",
      location_text: "Chatswood",
      lat: null,
      lng: null,
      contact_email: "coach@example.com",
      notes: "",
    });

    const edited = await call(`/api/helped-teams/${String(id)}`, {
      method: "PATCH",
      token: session.mentor,
      body: { notes: "Met at the regional", name: "Northside Robotics" },
    });
    expect(edited.status).toBe(200);
    expect((await snapshot()).helped_teams.find((t) => t.id === id)).toMatchObject({
      name: "Northside Robotics",
      notes: "Met at the regional",
      location_text: "Chatswood",
      contact_email: "coach@example.com",
    });

    await call(`/api/helped-teams/${String(id)}`, { method: "DELETE", token: session.mentor });
    expect((await snapshot()).helped_teams.find((t) => t.id === id)).toBeUndefined();
  });

  it("refuses duplicates and edits to teams that do not exist", async () => {
    const team = { program: "FRC", number: "5555", name: "Dupes" };
    expect((await post("/api/helped-teams", team)).status).toBe(201);
    expect((await post("/api/helped-teams", team)).status).toBe(409);

    const missing = await call("/api/helped-teams/424242", {
      method: "PATCH",
      token: session.mentor,
      body: { name: "Ghost" },
    });
    expect(missing.status).toBe(404);
  });

  it("is mentor-only", async () => {
    const reply = await call("/api/helped-teams", {
      method: "POST",
      token: session.impact,
      body: { program: "FRC", number: "1", name: "Nope" },
    });
    expect(reply.status).toBe(403);
  });
});
