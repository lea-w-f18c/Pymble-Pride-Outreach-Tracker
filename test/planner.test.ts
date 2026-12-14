import { beforeAll, describe, expect, it } from "vitest";
import type { Snapshot } from "../src/shared/types";
import { call, signInBoth, type Session } from "./helpers";

let session: Session;

beforeAll(async () => {
  session = await signInBoth();
});

const snapshot = async () => (await call<Snapshot>("/api/data", { token: session.impact })).body;

describe("calendar", () => {
  it("creates, edits and deletes events", async () => {
    const created = await call<{ id: number }>("/api/calendar", {
      method: "POST",
      token: session.impact,
      body: { title: "Open day", event_date: "2027-03-10", place: "Hall" },
    });
    expect(created.status).toBe(201);
    const id = created.body.id;

    expect((await snapshot()).calendar.find((e) => e.id === id)).toMatchObject({
      title: "Open day",
      event_date: "2027-03-10",
      place: "Hall",
      notes: "",
    });

    await call(`/api/calendar/${String(id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { notes: "Bring the robot" },
    });
    expect((await snapshot()).calendar.find((e) => e.id === id)).toMatchObject({
      title: "Open day",
      place: "Hall",
      notes: "Bring the robot",
    });

    await call(`/api/calendar/${String(id)}`, { method: "DELETE", token: session.impact });
    expect((await snapshot()).calendar.find((e) => e.id === id)).toBeUndefined();
  });

  it("checks titles and dates", async () => {
    const send = (body: Record<string, unknown>) =>
      call<{ error: string }>("/api/calendar", { method: "POST", token: session.impact, body });

    expect((await send({ event_date: "2027-03-10" })).body.error).toBe(
      "title must be 1 to 120 characters",
    );
    expect((await send({ title: "x", event_date: "soon" })).body.error).toBe(
      "Date must look like 2026-12-14",
    );
  });
});

describe("workshop tasks", () => {
  it("defaults to To do, accepts a due date and moves through statuses", async () => {
    const created = await call<{ id: number }>("/api/tasks", {
      method: "POST",
      token: session.impact,
      body: { title: "Sand the chassis", owner_name: "Sam" },
    });
    const id = created.body.id;
    expect((await snapshot()).tasks.find((t) => t.id === id)).toMatchObject({
      status: "To do",
      owner_name: "Sam",
      due_date: null,
    });

    await call(`/api/tasks/${String(id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { status: "Doing", due_date: "2027-01-05" },
    });
    expect((await snapshot()).tasks.find((t) => t.id === id)).toMatchObject({
      status: "Doing",
      due_date: "2027-01-05",
    });

    await call(`/api/tasks/${String(id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { due_date: "" },
    });
    expect((await snapshot()).tasks.find((t) => t.id === id)?.due_date).toBeNull();
  });

  it("rejects a status that is not on the board", async () => {
    const reply = await call<{ error: string }>("/api/tasks", {
      method: "POST",
      token: session.impact,
      body: { title: "Paint", status: "Blocked" },
    });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toBe("status must be one of: To do, Doing, Done");
  });
});

describe("3D print queue", () => {
  it("queues a part with defaults and updates it", async () => {
    const created = await call<{ id: number }>("/api/prints", {
      method: "POST",
      token: session.impact,
      body: { part: "Gripper finger", material: "PETG", grams: "12.5" },
    });
    const id = created.body.id;
    expect((await snapshot()).prints.find((p) => p.id === id)).toMatchObject({
      part: "Gripper finger",
      material: "PETG",
      grams: 12.5,
      status: "Queued",
    });

    await call(`/api/prints/${String(id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { status: "Done" },
    });
    expect((await snapshot()).prints.find((p) => p.id === id)?.status).toBe("Done");
  });

  it("rejects negative weights", async () => {
    const reply = await call<{ error: string }>("/api/prints", {
      method: "POST",
      token: session.impact,
      body: { part: "Bad", grams: -1 },
    });
    expect(reply.body.error).toBe("grams must be between 0 and 100000");
  });

  it("needs sign-in", async () => {
    expect((await call("/api/prints", { method: "POST", body: { part: "x" } })).status).toBe(401);
  });
});
