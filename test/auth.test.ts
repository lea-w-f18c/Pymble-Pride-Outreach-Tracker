import { describe, expect, it } from "vitest";
import { CODES, call, signIn } from "./helpers";

describe("sign-in", () => {
  it("accepts the impact code for the impact role and returns a usable token", async () => {
    const reply = await call<{ token: string; role: string; expires_at: number }>("/api/login", {
      method: "POST",
      body: { role: "impact", code: CODES.impact },
    });
    expect(reply.status).toBe(200);
    expect(reply.body.role).toBe("impact");
    expect(reply.body.token).toHaveLength(64);

    const data = await call("/api/data", { token: reply.body.token });
    expect(data.status).toBe(200);
  });

  it("lets a mentor code sign in as impact too", async () => {
    const reply = await call("/api/login", {
      method: "POST",
      body: { role: "impact", code: CODES.mentor },
    });
    expect(reply.status).toBe(200);
  });

  it("does not let the impact code sign in as mentor", async () => {
    const reply = await call<{ error: string }>("/api/login", {
      method: "POST",
      body: { role: "mentor", code: CODES.impact },
    });
    expect(reply.status).toBe(401);
    expect(reply.body.error).toBe("That code is not right");
  });

  it("rejects a wrong code and an empty code", async () => {
    for (const code of ["nope", ""]) {
      const reply = await call("/api/login", { method: "POST", body: { role: "impact", code } });
      expect(reply.status).toBe(401);
    }
  });

  it("locks an address out after five wrong codes without affecting other addresses", async () => {
    const attempt = (ip: string, code: string) =>
      call<{ error: string }>("/api/login", { method: "POST", ip, body: { role: "impact", code } });

    for (let i = 0; i < 5; i++) expect((await attempt("10.0.0.1", "wrong")).status).toBe(401);

    const locked = await attempt("10.0.0.1", CODES.impact);
    expect(locked.status).toBe(429);
    expect(locked.body.error).toMatch(/Too many wrong codes/);

    expect((await attempt("10.0.0.2", CODES.impact)).status).toBe(200);
  });

  it("rejects a body that is not JSON", async () => {
    const reply = await call<{ error: string }>("/api/login", {
      method: "POST",
      form: new FormData(),
    });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toBe("Send JSON");
  });

  it("ends the session on logout", async () => {
    const token = await signIn("impact");
    expect((await call("/api/data", { token })).status).toBe(200);
    expect((await call("/api/logout", { method: "POST", token })).status).toBe(200);
    expect((await call("/api/data", { token })).status).toBe(401);
  });
});

describe("access control", () => {
  it("asks for sign-in on staff routes", async () => {
    for (const path of ["/api/data", "/api/stats", "/api/export/teams.csv", "/api/geocode?q=x"]) {
      const reply = await call<{ error: string }>(path);
      expect(reply.status, path).toBe(401);
      expect(reply.body.error).toBe("Please sign in");
    }
  });

  it("rejects a made-up token", async () => {
    expect((await call("/api/data", { token: "a".repeat(64) })).status).toBe(401);
  });

  it("keeps mentor-only actions away from the impact role", async () => {
    const impact = await signIn("impact");
    const attempts = [
      call("/api/students", { method: "POST", token: impact, body: { name: "Pat Lee" } }),
      call("/api/teams/1", { method: "DELETE", token: impact }),
      call("/api/activities/1", { method: "DELETE", token: impact }),
      call("/api/activities/1/review", {
        method: "POST",
        token: impact,
        body: { status: "approved" },
      }),
      call("/api/export/teams.csv", { token: impact }),
    ];
    for (const reply of await Promise.all(attempts)) {
      expect(reply.status).toBe(403);
    }
  });

  it("serves the public routes without signing in", async () => {
    expect((await call("/api/public/teams")).status).toBe(200);
    expect((await call("/api/public/activities")).status).toBe(200);
    expect((await call("/api/config")).status).toBe(200);
  });

  it("answers unknown API paths with a JSON 404", async () => {
    const reply = await call<{ error: string }>("/api/nothing-here");
    expect(reply.status).toBe(404);
    expect(reply.body.error).toBe("Not found");
  });

  it("ignores a trailing slash", async () => {
    expect((await call("/api/public/teams/")).status).toBe(200);
  });
});
