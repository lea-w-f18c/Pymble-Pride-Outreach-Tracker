import { z } from "zod";
import {
  EVIDENCE_KINDS,
  PRINT_STATUSES,
  PROGRAMS,
  ROLES,
  STATUSES,
  TASK_STATUSES,
} from "./constants";

/**
 * Request schemas. Error messages are written for the people using the app, because the
 * frontend shows them as-is. Defaults are applied by the callers, not here, so `.partial()`
 * gives a true "only the fields that were sent" update schema.
 */

const asString = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
};

/** Trimmed text. null/undefined become "", so a missing required field reports its length rule. */
const text = (label: string, min: number, max: number) => {
  const message = `${label} must be ${String(min)} to ${String(max)} characters`;
  return z.preprocess(asString, z.string().trim().min(min, message).max(max, message));
};

const number = (label: string, min: number, max: number) => {
  const message = `${label} must be between ${String(min)} and ${String(max)}`;
  return z.coerce.number({ error: message }).min(min, message).max(max, message);
};

const wholeNumber = (label: string, min: number, max: number) =>
  number(label, min, max).transform((n) => Math.round(n));

const DATE_MESSAGE = "Date must look like 2026-12-14";

function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const dateString = z.string().refine(isRealDate, DATE_MESSAGE);
const isoDate = z.preprocess(asString, dateString);
/** A date, or null when blank. */
const optionalIsoDate = z.preprocess((v) => (v ? asString(v) : null), dateString.nullable());

/** A de-duplicated list of whole numbers; anything else in the list is ignored. */
const idList = z.preprocess(
  (v) => (Array.isArray(v) ? [...new Set(v.map(Number).filter(Number.isInteger))] : []),
  z.array(z.number()),
);

const entityId = z.coerce.number({ error: "Choose an activity" }).int("Choose an activity");

const oneOf = <const T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z.enum(values, { error: message });

const program = oneOf(PROGRAMS, "Program must be FRC, FTC, FLL, FGC or Other");
const reviewStatus = oneOf(STATUSES, "Bad status");

// ---------- sign-in ----------

export const loginBody = z.object({
  username: z.preprocess(asString, z.string().trim()),
  password: z.preprocess(asString, z.string()),
});

// ---------- accounts ----------

const username = z.preprocess(
  asString,
  z
    .string()
    .trim()
    .min(3, "Username must be 3 to 30 characters")
    .max(30, "Username must be 3 to 30 characters")
    .regex(/^[A-Za-z0-9._-]+$/, "Username can use letters, numbers, dots, dashes and underscores"),
);

const password = z.preprocess(
  asString,
  z
    .string()
    .min(8, "Password must be 8 to 100 characters")
    .max(100, "Password must be 8 to 100 characters"),
);

const accountRole = z.enum(ROLES, { error: "Role must be student, impact or mentor" });
/** Only 0 or 1 can be set. Super admin (2) is never granted through the app. */
const adminLevel = z.number({ error: "Bad admin level" }).int().min(0).max(1);
const linkedMember = z.number().int().nullable();

export const createUserBody = z.object({
  username,
  password,
  role: accountRole,
  admin_level: adminLevel.optional(),
  student_id: linkedMember.optional(),
});

export const updateUserBody = z.object({
  username: username.optional(),
  role: accountRole.optional(),
  admin_level: adminLevel.optional(),
  password: password.optional(),
  student_id: linkedMember.optional(),
});

export const changePasswordBody = z.object({
  current_password: z.preprocess(asString, z.string()),
  new_password: password,
});

// ---------- activities ----------

const activityFields = z.object({
  name: text("Activity name", 2, 120),
  type: z.preprocess(asString, z.string()),
  date: isoDate,
  people_reached: wholeNumber("People reached", 0, 1e7).optional(),
  other_teams_helped: wholeNumber("Other teams helped", 0, 1e5).optional(),
  location_text: text("Location", 0, 200).optional(),
  team_ids: idList.optional(),
  helped_team_ids: idList.optional(),
});

export const createActivityBody = activityFields;
export const updateActivityBody = activityFields.partial();

export const reviewActivityBody = z.object({
  status: reviewStatus,
  comment: text("Comment", 0, 300).optional(),
});

// ---------- hours ----------

const hoursFields = {
  activity_id: entityId,
  hours: number("Hours", 0.25, 24),
  team_ids: idList.refine((ids) => ids.length > 0, "Choose at least one team"),
  note: text("Note", 0, 200).optional(),
};

/** A claim names a registered member by id; the server fills in their name from the roster. */
const memberId = z.coerce.number({
  error: "Choose your name from the list. If it is missing, ask a mentor to add you.",
});

/** Students always log for themselves, so only staff need to send student_id. */
export const submitHoursBody = z.object({ ...hoursFields, student_id: memberId.optional() });

export const ownEntryKey = z.object({ key: z.preprocess(asString, z.string()) });
export const editOwnHoursBody = ownEntryKey.extend(hoursFields);

export const mineBody = z.object({
  entries: z
    .array(z.object({ id: z.coerce.number().int(), key: z.preprocess(asString, z.string()) }))
    .max(50),
});

export const reviewHoursBody = z.object({
  status: reviewStatus,
  student_id: z.coerce.number().int().optional(),
});

// ---------- people and teams ----------

export const studentBody = z.object({ name: text("Name", 2, 80) });

export const teamBody = z.object({
  program,
  number: text("Number", 1, 12),
  name: text("Name", 2, 80),
});

const helpedTeamFields = z.object({
  program,
  number: text("Number", 1, 12),
  name: text("Name", 2, 80),
  location_text: text("Location", 0, 200).optional(),
  contact_email: text("Email", 0, 120).optional(),
  notes: text("Notes", 0, 300).optional(),
});

export const createHelpedTeamBody = helpedTeamFields;
export const updateHelpedTeamBody = helpedTeamFields.partial();

// ---------- evidence (multipart form fields) ----------

export const evidenceForm = z.object({
  kind: z.enum(EVIDENCE_KINDS).catch("Document"),
  title: text("Title", 1, 120),
});

// ---------- calendar, tasks and 3D printing ----------

const calendarFields = z.object({
  title: text("title", 1, 120),
  event_date: isoDate,
  place: text("place", 0, 200).optional(),
  notes: text("notes", 0, 300).optional(),
});

const taskFields = z.object({
  title: text("title", 1, 120),
  owner_name: text("owner_name", 0, 80).optional(),
  due_date: optionalIsoDate.optional(),
  status: oneOf(TASK_STATUSES, `status must be one of: ${TASK_STATUSES.join(", ")}`).optional(),
});

const printFields = z.object({
  part: text("part", 1, 120),
  material: text("material", 0, 60).optional(),
  grams: number("grams", 0, 100000).optional(),
  status: oneOf(PRINT_STATUSES, `status must be one of: ${PRINT_STATUSES.join(", ")}`).optional(),
});

export const plannerSchemas = {
  calendar: { create: calendarFields, update: calendarFields.partial() },
  tasks: { create: taskFields, update: taskFields.partial() },
  prints: { create: printFields, update: printFields.partial() },
} as const;

// ---------- groups and pinning ----------

export const createGroupBody = z.object({ name: text("Group name", 2, 60) });
export const updateGroupBody = z.object({
  pinned: z.boolean({ error: "Bad pin value" }).optional(),
  description: text("Description", 0, 500).optional(),
});
export const organiseActivityBody = z.object({
  group_id: z.number().int().nullable().optional(),
  pinned: z.boolean().optional(),
  description: text("Description", 0, 500).optional(),
});
