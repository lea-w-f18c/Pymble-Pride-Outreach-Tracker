import { beforeAll, describe, expect, it } from "vitest";
import type { Snapshot } from "../src/shared/types";
import { call, createActivity, signInBoth, type Session } from "./helpers";

let session: Session;
beforeAll(async () => {
  session = await signInBoth();
});

const data = async () => (await call<Snapshot>("/api/data", { token: session.impact })).body;
const activity = async (id: number) => (await data()).activities.find((a) => a.id === id);
const addGroup = (name: string) =>
  call<{ id: number; error?: string }>("/api/groups", {
    method: "POST",
    token: session.impact,
    body: { name },
  });
const organise = (id: number, body: Record<string, unknown>) =>
  call<{ error?: string }>(`/api/activities/${String(id)}/organise`, {
    method: "PATCH",
    token: session.impact,
    body,
  });

describe("project groups and pinning", () => {
  it("groups and pins a session without sending it back for review", async () => {
    const id = await createActivity(session.impact);
    await call(`/api/activities/${String(id)}/review`, {
      method: "POST",
      token: session.mentor,
      body: { status: "approved" },
    });
    const group = await addGroup("Primary schools");
    expect(group.status).toBe(201);

    expect((await organise(id, { group_id: group.body.id })).status).toBe(200);
    expect((await organise(id, { pinned: true })).status).toBe(200);
    expect(await activity(id)).toMatchObject({
      group_id: group.body.id,
      pinned: true,
      status: "approved",
    });
  });

  it("refuses a repeated name in any case, a short name and an unknown group", async () => {
    await addGroup("Libraries");
    expect((await addGroup("LIBRARIES")).status).toBe(409);
    expect((await addGroup("a")).body.error).toBe("Group name must be 2 to 60 characters");
    const id = await createActivity(session.impact);
    expect((await organise(id, { group_id: 424242 })).body.error).toBe("Group not found");
  });

  it("lists pinned groups first", async () => {
    await addGroup("Alpha");
    const zulu = await addGroup("Zulu");
    await call(`/api/groups/${String(zulu.body.id)}`, {
      method: "PATCH",
      token: session.impact,
      body: { pinned: true },
    });
    expect((await data()).groups[0]).toMatchObject({ name: "Zulu", pinned: true });
  });

  it("saves a description for a session and a group, and refuses a very long one", async () => {
    const id = await createActivity(session.impact);
    const group = await addGroup("Described");
    expect((await organise(id, { description: "Ran the robot demo" })).status).toBe(200);
    expect(
      (
        await call(`/api/groups/${String(group.body.id)}`, {
          method: "PATCH",
          token: session.impact,
          body: { description: "Visits to local schools" },
        })
      ).status,
    ).toBe(200);
    expect(await activity(id)).toMatchObject({ description: "Ran the robot demo", pinned: false });
    expect((await data()).groups.find((g) => g.id === group.body.id)).toMatchObject({
      description: "Visits to local schools",
      pinned: false,
    });
    expect((await organise(id, { description: "x".repeat(501) })).body.error).toBe(
      "Description must be 0 to 500 characters",
    );
  });

  it("keeps the sessions when a group is removed", async () => {
    const id = await createActivity(session.impact);
    const group = await addGroup("Short lived");
    await organise(id, { group_id: group.body.id });
    await call(`/api/groups/${String(group.body.id)}`, { method: "DELETE", token: session.impact });
    expect(await activity(id)).toMatchObject({ group_id: null });
  });
});
