import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { geocode } from "../src/services/geocode";
import { addHelpedTeam, editHelpedTeam } from "../src/services/helpedTeams";

afterEach(() => {
  vi.restoreAllMocks();
});

const answer = (body: unknown, status = 200) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(() => Promise.resolve(Response.json(body, { status })));
const stored = (id: number) =>
  env.DB.prepare("SELECT lat, lng FROM helped_teams WHERE id = ?").bind(id).first();

describe("finding places", () => {
  it("uses the map key when there is no lookup key, with no country limit", async () => {
    const fetched = answer([{ lat: "51.5", lon: "-0.12" }]);
    expect(await geocode(env, "London, United Kingdom")).toEqual({ lat: 51.5, lng: -0.12 });
    const url = new URL((fetched.mock.calls[0]?.[0] as URL).href);
    expect(url.searchParams.get("key")).toBe("test-secret-map-key");
    expect(url.searchParams.get("q")).toBe("London, United Kingdom");
    expect(url.searchParams.has("countrycodes")).toBe(false);
  });

  it("tries an unplaced team again when its place is saved unchanged", async () => {
    answer({ error: "Unable to geocode" }, 404);
    const added = await addHelpedTeam(env, {
      program: "FRC",
      number: "9999",
      name: "Overseas",
      location_text: "Istanbul, Turkey",
    });
    expect(added.geocoded).toBe(false);

    vi.restoreAllMocks();
    const retry = answer([{ lat: "41.0", lon: "28.9" }]);
    await editHelpedTeam(env, added.id, { location_text: "Istanbul, Turkey" });
    expect(await stored(added.id)).toEqual({ lat: 41, lng: 28.9 });

    // Once placed, saving the same text does not look it up again.
    await editHelpedTeam(env, added.id, { location_text: "Istanbul, Turkey" });
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
