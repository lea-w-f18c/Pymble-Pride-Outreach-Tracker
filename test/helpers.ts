import { exports } from "cloudflare:workers";
import type { Role } from "../src/shared/constants";

/** The first sign-in: username "admin" with the MENTOR_CODE secret creates the first super admin. */
export const FIRST_ADMIN = { username: "admin", password: "test-mentor-code" } as const;
export const PASSWORD = "correct-horse-battery";

interface Options {
  method?: string;
  token?: string;
  body?: unknown;
  form?: FormData;
  /** Pretend to be this client address (rate limits are per address). */
  ip?: string;
}

export interface Reply<T> {
  status: number;
  body: T;
  headers: Headers;
}

/** Calls the Worker the way a browser would and parses a JSON reply. */
export async function call<T = Record<string, unknown>>(
  path: string,
  options: Options = {},
): Promise<Reply<T>> {
  const headers = new Headers();
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
  if (options.ip) headers.set("CF-Connecting-IP", options.ip);

  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.body);
  }

  const response = await exports.default.fetch(
    new Request(`https://test.local${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
    }),
  );
  const type = response.headers.get("Content-Type") ?? "";
  let parsed: unknown;
  if (type.includes("json")) parsed = await response.json();
  else if (type.startsWith("text/")) parsed = await response.text();
  else parsed = await response.arrayBuffer(); // files: keep the bytes intact
  return { status: response.status, headers: response.headers, body: parsed as T };
}

let nextAddress = 1;

/** Each call comes from its own made-up address unless one is given, so lock-outs stay in their own test. */
export async function login(
  username: string,
  password: string,
  ip = "10.200." + String(Math.floor(nextAddress / 250)) + "." + String(nextAddress++ % 250),
) {
  return call<{
    token: string;
    role: Role;
    username: string;
    admin_level: number;
    student_id: number | null;
  }>("/api/login", { method: "POST", ip, body: { username, password } });
}

let adminToken = "";

/** The super admin (a mentor). Created by the first sign-in. */
async function superAdmin(): Promise<string> {
  const reply = await login(FIRST_ADMIN.username, FIRST_ADMIN.password);
  return reply.body.token;
}

/** Makes an account (as the super admin) if it does not exist yet. */
export async function makeAccount(
  username: string,
  role: Role,
  extra: Record<string, unknown> = {},
): Promise<void> {
  adminToken = await superAdmin();
  await call("/api/users", {
    method: "POST",
    token: adminToken,
    body: { username, password: PASSWORD, role, ...extra },
  });
}

/** A signed-in token for a ready-made account of that role (mentor = the super admin). */
export async function signIn(role: Role): Promise<string> {
  if (role === "mentor") return superAdmin();
  if (role === "impact") {
    await makeAccount("impact-user", "impact");
    return (await login("impact-user", PASSWORD)).body.token;
  }
  const token = await superAdmin();
  const member = await registerStudent(token, "Test Student");
  await makeAccount("test-student", "student", { student_id: member });
  return (await login("test-student", PASSWORD)).body.token;
}

export interface Session {
  impact: string;
  mentor: string;
}

export async function signInBoth(): Promise<Session> {
  return { impact: await signIn("impact"), mentor: await signIn("mentor") };
}

/** Team ids seeded by the first migration. */
export async function seededTeamIds(): Promise<{ pride: number; bees: number }> {
  const teams = await call<{ id: number; number: string }[]>("/api/public/teams", {
    token: await signIn("impact"),
  });
  const id = (number: string) => teams.body.find((t) => t.number === number)?.id ?? 0;
  return { pride: id("6510"), bees: id("23636") };
}

export async function createActivity(
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<number> {
  const teams = await seededTeamIds();
  const reply = await call<{ id: number }>("/api/activities", {
    method: "POST",
    token,
    body: {
      name: "Library robotics demo",
      type: "Event",
      date: "2026-12-01",
      people_reached: 40,
      team_ids: [teams.pride],
      ...overrides,
    },
  });
  return reply.body.id;
}

/** Registers a member (as a mentor would) and returns their id; an existing one is reused. */
export async function registerStudent(mentorToken: string, name: string): Promise<number> {
  const made = await call<{ id: number }>("/api/students", {
    method: "POST",
    token: mentorToken,
    body: { name },
  });
  if (made.status === 201 || made.status === 200) return made.body.id;
  const roster = await call<{ id: number; name: string }[]>("/api/public/students", {
    token: mentorToken,
  });
  return roster.body.find((s) => s.name === name)?.id ?? 0;
}
