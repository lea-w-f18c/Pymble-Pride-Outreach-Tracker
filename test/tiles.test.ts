import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Bindings } from "../src/env";
import { fetchTile, mapEnabled, parseTile } from "../src/services/tiles";
import { call, signInBoth, type Session } from "./helpers";

let session: Session;

beforeAll(async () => {
  session = await signInBoth();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/** Pretends to be LocationIQ and records what the Worker asked it for. */
function fakeLocationIq(status = 200) {
  const asked: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    asked.push(input instanceof Request ? input.url : String(input));
    return Promise.resolve(
      status === 200
        ? new Response(PNG, { headers: { "Content-Type": "image/png" } })
        : new Response("no", { status }),
    );
  });
  return asked;
}

describe("map tile proxy", () => {
  it("only serves signed-in staff", async () => {
    const asked = fakeLocationIq();
    expect((await call("/api/tiles/3/1/1")).status).toBe(401);
    expect((await call("/api/tiles/3/1/1", { token: "not-a-real-token" })).status).toBe(401);
    expect(asked).toHaveLength(0);
  });

  it("fetches the tile with the secret key and returns the image", async () => {
    const asked = fakeLocationIq();
    const reply = await call<ArrayBuffer>("/api/tiles/4/3/5", { token: session.impact });
    expect(reply.status).toBe(200);
    expect(reply.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(reply.body)).toEqual(PNG);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("/v2/obk/r/4/3/5.png");
    expect(asked[0]).toContain("key=test-secret-map-key");
  });

  it("never puts the key in anything the browser receives", async () => {
    fakeLocationIq();
    const reply = await call("/api/tiles/4/2/6", { token: session.mentor });
    const everything = JSON.stringify([...reply.headers.entries()]);
    expect(everything).not.toContain("test-secret-map-key");
    expect(everything).not.toContain(session.mentor);
  });

  it("serves a repeat request from the cache without asking LocationIQ again", async () => {
    const asked = fakeLocationIq();
    await call("/api/tiles/5/10/12", { token: session.impact });
    await new Promise((resolve) => setTimeout(resolve, 100)); // let the cache write finish
    const again = await call("/api/tiles/5/10/12", { token: session.mentor });
    expect(again.status).toBe(200);
    expect(asked).toHaveLength(1);
  });

  it("rejects addresses that are not real tiles before contacting LocationIQ", async () => {
    const asked = fakeLocationIq();
    for (const path of [
      "/api/tiles/19/0/0", // too deep
      "/api/tiles/2/4/0", // x outside a 4x4 grid
      "/api/tiles/2/0/4", // y outside it
      "/api/tiles/2/-1/0",
      "/api/tiles/2/1.5/0",
      "/api/tiles/abc/0/0",
      "/api/tiles/2/0/0%2F..%2Fsecret",
    ]) {
      const reply = await call(path, { token: session.impact });
      expect([404, 400], path).toContain(reply.status);
    }
    expect(asked).toHaveLength(0);
  });

  it("reports a map service failure as a 502 with no key in the message", async () => {
    fakeLocationIq(403);
    const reply = await call<{ error: string }>("/api/tiles/6/20/20", { token: session.impact });
    expect(reply.status).toBe(502);
    expect(reply.body.error).not.toContain("test-secret-map-key");
  });
});

describe("tile helpers", () => {
  it("parses only whole tile numbers inside the zoom's grid", () => {
    expect(parseTile("0", "0", "0")).toEqual({ z: 0, x: 0, y: 0 });
    expect(parseTile("18", "262143", "0")).toEqual({ z: 18, x: 262143, y: 0 });
    expect(parseTile("1", "2", "0")).toBeNull();
    expect(parseTile("19", "0", "0")).toBeNull();
    expect(parseTile("1", "01x", "0")).toBeNull();
  });

  it("is off when no key is configured, and falls back to the lookup key", async () => {
    const none = {} as Bindings;
    expect(mapEnabled(none)).toBe(false);
    expect(await fetchTile(none, { z: 1, x: 0, y: 0 })).toMatchObject({ ok: false, status: 503 });

    const asked = fakeLocationIq();
    const lookupOnly = { LOCATIONIQ_KEY: "lookup-key" } as Bindings;
    expect(mapEnabled(lookupOnly)).toBe(true);
    expect(await fetchTile(lookupOnly, { z: 1, x: 0, y: 0 })).toMatchObject({ ok: true });
    expect(asked[0]).toContain("key=lookup-key");
  });
});
