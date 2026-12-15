import { beforeEach, describe, expect, it } from "vitest";
import {
  FIRST_ADMIN,
  PASSWORD,
  call,
  createActivity,
  login,
  makeAccount,
  registerStudent,
  signIn,
} from "./helpers";

interface Account {
  id: number;
  username: string;
  role: string;
  admin_level: number;
  manageable: boolean;
}

let superToken = "";

const accounts = async (token: string) => (await call<Account[]>("/api/users", { token })).body;
const idOf = async (token: string, username: string) =>
  (await accounts(token)).find((a) => a.username === username)?.id ?? 0;

const create = (token: string, body: Record<string, unknown>) =>
  call<{ id: number; error?: string }>("/api/users", {
    method: "POST",
    token,
    body: { password: PASSWORD, ...body },
  });

const change = (token: string, id: number, body: Record<string, unknown>) =>
  call<{ error?: string }>(`/api/users/${String(id)}`, { method: "PATCH", token, body });

beforeEach(async () => {
  superToken = await signIn("mentor");
});

describe("the first sign-in", () => {
  it("creates a super admin from the mentor secret, and only while there is none", async () => {
    const first = await login(FIRST_ADMIN.username, FIRST_ADMIN.password);
    expect(first.status).toBe(200);
    expect(first.body.role).toBe("mentor");
    expect(first.body.admin_level).toBe(2);
    expect((await login("admin", "something-else")).status).toBe(401);
  });

  it("does not hand out a second super admin if the first account is renamed away", async () => {
    // The bootstrap only works while no super admin exists; one already does.
    await login(FIRST_ADMIN.username, FIRST_ADMIN.password);
    const other = await login("Admin", FIRST_ADMIN.password);
    expect(other.status).toBe(200); // same account (names ignore case), not a new one
    expect((await accounts(superToken)).filter((a) => a.admin_level === 2)).toHaveLength(1);
  });
});

describe("who can manage accounts", () => {
  it("keeps the account list away from people who are not admins", async () => {
    await makeAccount("impact-user", "impact");
    const impact = (await login("impact-user", PASSWORD)).body.token;
    expect((await call("/api/users", { token: impact })).status).toBe(403);
    expect((await create(impact, { username: "sneaky", role: "mentor" })).status).toBe(403);
  });

  it("lets an admin make and manage ordinary accounts", async () => {
    await create(superToken, { username: "helper", role: "mentor", admin_level: 1 });
    const admin = (await login("helper", PASSWORD)).body.token;

    const made = await create(admin, { username: "volunteer", role: "impact" });
    expect(made.status).toBe(201);
    const id = await idOf(admin, "volunteer");
    expect((await change(admin, id, { role: "mentor" })).status).toBe(200);
    expect((await change(admin, id, { password: "a-brand-new-one" })).status).toBe(200);
    expect((await login("volunteer", "a-brand-new-one")).status).toBe(200);
    expect(
      (await call(`/api/users/${String(id)}`, { method: "DELETE", token: admin })).status,
    ).toBe(200);
    expect((await login("volunteer", "a-brand-new-one")).status).toBe(401);
  });

  it("stops an admin making or removing admins", async () => {
    await create(superToken, { username: "helper", role: "mentor", admin_level: 1 });
    await create(superToken, { username: "second", role: "mentor", admin_level: 1 });
    await create(superToken, { username: "volunteer", role: "impact" });
    const admin = (await login("helper", PASSWORD)).body.token;

    expect((await create(admin, { username: "xray", role: "impact", admin_level: 1 })).status).toBe(
      403,
    );
    const volunteer = await idOf(admin, "volunteer");
    expect((await change(admin, volunteer, { admin_level: 1 })).status).toBe(403);

    const second = await idOf(admin, "second");
    expect((await change(admin, second, { admin_level: 0 })).status).toBe(403);
    expect((await change(admin, second, { password: "take-over-attempt" })).status).toBe(403);
    expect(
      (await call(`/api/users/${String(second)}`, { method: "DELETE", token: admin })).status,
    ).toBe(403);
    expect((await login("second", PASSWORD)).status).toBe(200);
  });

  it("lets a super admin make and remove admins", async () => {
    await create(superToken, { username: "volunteer", role: "impact" });
    const id = await idOf(superToken, "volunteer");
    expect((await change(superToken, id, { admin_level: 1 })).status).toBe(200);
    expect((await login("volunteer", PASSWORD)).body.admin_level).toBe(1);
    expect((await change(superToken, id, { admin_level: 0 })).status).toBe(200);
    // The change applies to someone already signed in, with no wait.
    const token = (await login("volunteer", PASSWORD)).body.token;
    await change(superToken, id, { admin_level: 1 });
    expect((await call("/api/users", { token })).status).toBe(200);
    await change(superToken, id, { admin_level: 0 });
    expect((await call("/api/users", { token })).status).toBe(403);
  });

  it("never makes a super admin through the app, and super admins cannot be touched", async () => {
    expect(
      (await create(superToken, { username: "boss", role: "mentor", admin_level: 2 })).status,
    ).toBe(400);
    await create(superToken, { username: "volunteer", role: "impact" });
    const id = await idOf(superToken, "volunteer");
    expect((await change(superToken, id, { admin_level: 2 })).status).toBe(400);

    // The only super admin cannot be changed or removed, not even by themselves through this screen.
    const me = await idOf(superToken, FIRST_ADMIN.username);
    expect((await change(superToken, me, { admin_level: 0 })).status).toBe(403);
    expect((await change(superToken, me, { role: "student" })).status).toBe(403);
    expect(
      (await call(`/api/users/${String(me)}`, { method: "DELETE", token: superToken })).status,
    ).toBe(403);
    const list = await accounts(superToken);
    expect(list.find((a) => a.username === FIRST_ADMIN.username)?.manageable).toBe(false);
  });

  it("shows each viewer which accounts they may manage", async () => {
    await create(superToken, { username: "helper", role: "mentor", admin_level: 1 });
    await create(superToken, { username: "volunteer", role: "impact" });
    const admin = (await login("helper", PASSWORD)).body.token;
    const seen = Object.fromEntries((await accounts(admin)).map((a) => [a.username, a.manageable]));
    expect(seen).toMatchObject({ admin: false, helper: false, volunteer: true });
    const seenBySuper = Object.fromEntries(
      (await accounts(superToken)).map((a) => [a.username, a.manageable]),
    );
    // A super admin may manage admins, but not themselves.
    expect(seenBySuper).toMatchObject({ admin: false, helper: true, volunteer: true });
  });
});

describe("renaming an account", () => {
  it("changes the username, keeps the password and ignores case when checking for clashes", async () => {
    await create(superToken, { username: "pat", role: "impact" });
    await create(superToken, { username: "sam", role: "impact" });
    const id = await idOf(superToken, "pat");

    expect((await change(superToken, id, { username: "patricia" })).status).toBe(200);
    expect((await login("patricia", PASSWORD)).status).toBe(200);
    expect((await login("pat", PASSWORD)).status).toBe(401);

    const taken = await change(superToken, id, { username: "SAM" });
    expect(taken.status).toBe(409);
    expect(taken.body.error).toBe("That username is already taken");

    // Only the capital letters change: allowed, and the same account.
    expect((await change(superToken, id, { username: "Patricia" })).status).toBe(200);
    expect((await accounts(superToken)).find((a) => a.id === id)?.username).toBe("Patricia");
  });

  it("applies the same rules as creating an account", async () => {
    await create(superToken, { username: "pat", role: "impact" });
    const id = await idOf(superToken, "pat");
    for (const username of ["ab", "has space", "x".repeat(31)]) {
      expect((await change(superToken, id, { username })).status, username).toBe(400);
    }
  });

  it("follows who may manage whom", async () => {
    await create(superToken, { username: "helper", role: "mentor", admin_level: 1 });
    await create(superToken, { username: "second", role: "mentor", admin_level: 1 });
    await create(superToken, { username: "pat", role: "impact" });
    const admin = (await login("helper", PASSWORD)).body.token;
    expect((await change(admin, await idOf(admin, "pat"), { username: "patty" })).status).toBe(200);
    expect((await change(admin, await idOf(admin, "second"), { username: "other" })).status).toBe(
      403,
    );
    const boss = await idOf(superToken, FIRST_ADMIN.username);
    expect((await change(superToken, boss, { username: "someone-else" })).status).toBe(403);
  });
});

describe("creating accounts", () => {
  it("refuses a taken username (any case), a short password and odd characters", async () => {
    expect((await create(superToken, { username: "pat", role: "impact" })).status).toBe(201);
    expect((await create(superToken, { username: "PAT", role: "impact" })).status).toBe(409);
    expect(
      (await create(superToken, { username: "sam", role: "impact", password: "short" })).status,
    ).toBe(400);
    expect((await create(superToken, { username: "a b", role: "impact" })).status).toBe(400);
    expect((await create(superToken, { username: "ab", role: "impact" })).status).toBe(400);
    expect((await create(superToken, { username: "okay-name", role: "wizard" })).status).toBe(400);
  });

  it("never stores or returns the password", async () => {
    await create(superToken, { username: "pat", role: "impact" });
    const text = JSON.stringify(await accounts(superToken));
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("pbkdf2");
  });

  it("needs a member for a student, and gives each member one account", async () => {
    expect((await create(superToken, { username: "stu", role: "student" })).status).toBe(400);
    const alex = await registerStudent(superToken, "Alex Chen");
    expect(
      (await create(superToken, { username: "alex", role: "student", student_id: alex })).status,
    ).toBe(201);
    expect(
      (await create(superToken, { username: "alex2", role: "student", student_id: alex })).status,
    ).toBe(409);
    expect(
      (await create(superToken, { username: "ghost", role: "student", student_id: 424242 })).status,
    ).toBe(400);
  });

  it("removes an account when its member is removed", async () => {
    const alex = await registerStudent(superToken, "Alex Chen");
    await create(superToken, { username: "alex", role: "student", student_id: alex });
    await call(`/api/students/${String(alex)}`, { method: "DELETE", token: superToken });
    expect((await login("alex", PASSWORD)).status).toBe(401);
  });
});

describe("passwords", () => {
  it("lets anyone change their own password and signs out their other devices", async () => {
    await makeAccount("pw-user", "impact");
    const here = (await login("pw-user", PASSWORD)).body.token;
    const elsewhere = (await login("pw-user", PASSWORD)).body.token;

    const wrongCurrent = await call<{ error: string }>("/api/account/password", {
      method: "POST",
      token: here,
      body: { current_password: "nope-nope", new_password: "a-fresh-password" },
    });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error).toBe("Your current password is not right");

    const ok = await call("/api/account/password", {
      method: "POST",
      token: here,
      body: { current_password: PASSWORD, new_password: "a-fresh-password" },
    });
    expect(ok.status).toBe(200);
    expect((await call("/api/data", { token: here })).status).toBe(200);
    expect((await call("/api/data", { token: elsewhere })).status).toBe(401);
    expect((await login("pw-user", PASSWORD)).status).toBe(401);
    expect((await login("pw-user", "a-fresh-password")).status).toBe(200);
  });

  it("signs a person out everywhere when an admin resets their password", async () => {
    await makeAccount("pw-user", "impact");
    const token = (await login("pw-user", PASSWORD)).body.token;
    const id = await idOf(superToken, "pw-user");
    await change(superToken, id, { password: "reset-by-admin" });
    expect((await call("/api/data", { token })).status).toBe(401);
  });

  it("lets a student change their own password", async () => {
    const student = await signIn("student");
    const reply = await call("/api/account/password", {
      method: "POST",
      token: student,
      body: { current_password: PASSWORD, new_password: "student-new-pass" },
    });
    expect(reply.status).toBe(200);
  });
});

describe("a student logs hours only as themselves", () => {
  it("fixes the member to their own, whatever they send", async () => {
    const alex = await registerStudent(superToken, "Alex Chen");
    const other = await registerStudent(superToken, "Sam Park");
    await create(superToken, { username: "alex", role: "student", student_id: alex });
    const token = (await login("alex", PASSWORD)).body.token;

    const activity = await createActivity(superToken);
    const teams = await call<{ id: number }[]>("/api/public/teams", { token });
    const sent = await call("/api/public/hours", {
      method: "POST",
      token,
      body: {
        activity_id: activity,
        hours: 1,
        team_ids: [teams.body[0]?.id],
        student_id: other,
      },
    });
    expect(sent.status).toBe(201);

    const data = await call<{ activities: { entries: { student_id: number | null }[] }[] }>(
      "/api/data",
      { token: superToken },
    );
    const entries = data.body.activities.flatMap((a) => a.entries);
    expect(entries.filter((e) => e.student_id === alex)).toHaveLength(1);
    expect(entries.some((e) => e.student_id === other)).toBe(false);
  });

  it("shows a student only themselves in the member list", async () => {
    const alex = await registerStudent(superToken, "Alex Chen");
    await registerStudent(superToken, "Sam Park");
    await create(superToken, { username: "alex", role: "student", student_id: alex });
    const token = (await login("alex", PASSWORD)).body.token;
    const list = await call<{ id: number; name: string }[]>("/api/public/students", { token });
    expect(list.body).toEqual([{ id: alex, name: "Alex Chen" }]);
  });

  it("lets staff log for any member", async () => {
    const sam = await registerStudent(superToken, "Sam Park");
    const activity = await createActivity(superToken);
    const teams = await call<{ id: number }[]>("/api/public/teams", { token: superToken });
    const reply = await call("/api/public/hours", {
      method: "POST",
      token: superToken,
      body: { activity_id: activity, hours: 0.5, team_ids: [teams.body[0]?.id], student_id: sam },
    });
    expect(reply.status).toBe(201);
    const none = await call<{ error: string }>("/api/public/hours", {
      method: "POST",
      token: superToken,
      body: { activity_id: activity, hours: 0.5, team_ids: [teams.body[0]?.id] },
    });
    expect(none.status).toBe(400);
  });
});
