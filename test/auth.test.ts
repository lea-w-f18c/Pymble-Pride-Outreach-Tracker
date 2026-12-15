import { describe, expect, it } from "vitest";
import { CODES, call, signIn, signInBoth } from "./helpers";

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

  it("closes every API route to anyone who is not signed in", async () => {
    // Every route the app has, with the right method, plus ones that do not exist.
    const routes: [string, string][] = [
      ["GET", "/api/config"],
      ["GET", "/api/public/teams"],
      ["GET", "/api/public/students"],
      ["GET", "/api/public/activities"],
      ["POST", "/api/public/hours"],
      ["PATCH", "/api/public/hours/1"],
      ["DELETE", "/api/public/hours/1"],
      ["POST", "/api/public/mine"],
      ["GET", "/api/data"],
      ["GET", "/api/stats"],
      ["GET", "/api/tiles/1/0/0"],
      ["GET", "/api/geocode?q=Sydney"],
      ["GET", "/api/export/teams.csv"],
      ["GET", "/api/evidence/1/file"],
      ["POST", "/api/activities"],
      ["POST", "/api/students"],
      ["POST", "/api/teams"],
      ["POST", "/api/helped-teams"],
      ["POST", "/api/calendar"],
      ["GET", "/api/nothing-here"],
      ["GET", "/api/public/teams/"],
      ["GET", "/api/PUBLIC/teams"],
      ["GET", "/api/login-not"],
    ];
    for (const [method, path] of routes) {
      const reply = await call<{ error: string }>(path, { method });
      expect(reply.status, `${method} ${path}`).toBe(401);
      expect(reply.body.error, `${method} ${path}`).toBe("Please sign in");
    }
  });

  it("lets a student log hours and nothing else", async () => {
    const token = await signIn("student");
    for (const path of ["/api/public/teams", "/api/public/students", "/api/public/activities"]) {
      expect((await call(path, { token })).status, path).toBe(200);
    }
    const closed: [string, string][] = [
      ["GET", "/api/config"],
      ["GET", "/api/data"],
      ["GET", "/api/stats"],
      ["GET", "/api/tiles/1/0/0"],
      ["GET", "/api/geocode?q=Sydney"],
      ["GET", "/api/export/teams.csv"],
      ["GET", "/api/evidence/1/file"],
      ["POST", "/api/activities"],
      ["PATCH", "/api/activities/1/organise"],
      ["POST", "/api/hours/1/review"],
      ["POST", "/api/students"],
      ["DELETE", "/api/students/1"],
      ["POST", "/api/teams"],
      ["POST", "/api/helped-teams"],
      ["POST", "/api/calendar"],
      ["POST", "/api/groups"],
      ["DELETE", "/api/groups/1"],
      ["GET", "/api/nothing-here"],
      ["GET", "/api/PUBLIC/teams"],
    ];
    for (const [method, path] of closed) {
      expect((await call(path, { method, token })).status, `${method} ${path}`).toBe(403);
    }
  });

  it("keeps the student code to the student role", async () => {
    for (const role of ["impact", "mentor"]) {
      const reply = await call("/api/login", {
        method: "POST",
        ip: "10.9.0.1",
        body: { role, code: CODES.student },
      });
      expect(reply.status, role).toBe(401);
    }
    const staffCode = await call("/api/login", {
      ip: "10.9.0.1",
      method: "POST",
      body: { role: "student", code: CODES.impact },
    });
    expect(staffCode.status).toBe(401);
  });

  it("treats a bad, empty or expired token the same as no token", async () => {
    for (const token of ["nope", "0".repeat(64)]) {
      expect((await call("/api/public/teams", { token })).status).toBe(401);
    }
    const { impact } = await signInBoth();
    await call("/api/logout", { method: "POST", token: impact });
    expect((await call("/api/public/teams", { token: impact })).status).toBe(401);
  });

  it("lets only login and logout through without a sign-in", async () => {
    const wrong = await call("/api/login", { method: "POST", body: { role: "impact", code: "x" } });
    expect(wrong.status).toBe(401); // refused for the wrong code, not because the route is closed
    expect((wrong.body as { error: string }).error).toBe("That code is not right");
    expect((await call("/api/logout", { method: "POST" })).status).toBe(200);
  });

  it("serves the public routes once signed in", async () => {
    const { impact } = await signInBoth();
    expect((await call("/api/public/teams", { token: impact })).status).toBe(200);
    expect((await call("/api/public/activities", { token: impact })).status).toBe(200);
    expect((await call("/api/config", { token: impact })).status).toBe(200);
  });

  it("answers unknown API paths with a JSON 404 once signed in", async () => {
    const { impact } = await signInBoth();
    const reply = await call<{ error: string }>("/api/nothing-here", { token: impact });
    expect(reply.status).toBe(404);
    expect(reply.body.error).toBe("Not found");
  });

  it("ignores a trailing slash", async () => {
    const { impact } = await signInBoth();
    expect((await call("/api/public/teams/", { token: impact })).status).toBe(200);
  });
});
