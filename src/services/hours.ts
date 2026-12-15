import type { z } from "zod";
import { isOpenActivity } from "../db/activities";
import {
  createEntry,
  deleteEntry,
  findEntry,
  ownEntryView,
  reviewEntry,
  updateOwnEntry,
  type StoredEntry,
} from "../db/hours";
import { findActiveStudent, findOrCreateStudent, studentExists } from "../db/students";
import type { AuthUser, Bindings } from "../env";
import { badRequest, notFound } from "../errors";
import { randomToken, sha256Hex } from "../lib/crypto";
import { LIMITS, type Status } from "../shared/constants";
import type { editOwnHoursBody, submitHoursBody } from "../shared/schemas";
import type { OwnEntry } from "../shared/types";
import { assertNotLimited, recordUse } from "./rateLimit";
import { assertTeamsExist } from "./teams";

type SubmitInput = z.output<typeof submitHoursBody>;
type EditInput = z.output<typeof editOwnHoursBody>;

const toMinutes = (hours: number): number => Math.round(hours * 60);

async function assertOpenActivity(db: D1Database, id: number): Promise<void> {
  if (!(await isOpenActivity(db, id))) badRequest("Choose an activity");
}

/**
 * A signed-in person submits a claim for a registered member (a student: only themselves). They get back a private key which proves the
 * claim is theirs when they later edit or withdraw it from the same device.
 */
export async function submitHours(
  env: Bindings,
  caller: string,
  input: SubmitInput,
  actor: AuthUser,
): Promise<{ id: number; key: string }> {
  const db = env.DB;
  await assertNotLimited(
    db,
    caller,
    "hours",
    LIMITS.hoursSubmit,
    "Too many submissions. Try again later.",
  );
  await assertOpenActivity(db, input.activity_id);
  await assertTeamsExist(db, "teams", input.team_ids);
  // A student can only log for themselves; staff choose the member.
  const memberId = actor.role === "student" ? actor.studentId : input.student_id;
  const student =
    (memberId ? await findActiveStudent(db, memberId) : null) ??
    badRequest("Choose your name from the list. If it is missing, ask a mentor to add you.");

  const key = randomToken();
  const id = await createEntry(db, {
    activityId: input.activity_id,
    studentId: student.id,
    submittedName: student.name,
    minutes: toMinutes(input.hours),
    note: input.note ?? "",
    teamIds: input.team_ids,
    editKeyHash: await sha256Hex(key),
  });
  await recordUse(db, caller, "hours");
  return { id, key };
}

/** Finds a claim only if `key` is the one issued when it was submitted. */
export async function findOwnedEntry(
  db: D1Database,
  id: number,
  key: string,
): Promise<StoredEntry | null> {
  if (!id || !key) return null;
  const entry = await findEntry(db, id);
  return entry?.edit_key_hash && entry.edit_key_hash === (await sha256Hex(key)) ? entry : null;
}

export async function ownedEntryOrFail(
  db: D1Database,
  id: number,
  key: string,
): Promise<StoredEntry> {
  return (
    (await findOwnedEntry(db, id, key)) ?? notFound("That record was not found on this device")
  );
}

export async function editOwnHours(
  env: Bindings,
  caller: string,
  id: number,
  input: EditInput,
): Promise<void> {
  const db = env.DB;
  await ownedEntryOrFail(db, id, input.key);
  await assertNotLimited(
    db,
    caller,
    "hours",
    LIMITS.hoursEdit,
    "Too many changes. Try again later.",
  );
  await assertOpenActivity(db, input.activity_id);
  await assertTeamsExist(db, "teams", input.team_ids);
  await updateOwnEntry(db, id, {
    activityId: input.activity_id,
    minutes: toMinutes(input.hours),
    note: input.note ?? "",
    teamIds: input.team_ids,
  });
  await recordUse(db, caller, "hours");
}

export async function withdrawOwnHours(db: D1Database, id: number, key: string): Promise<void> {
  await ownedEntryOrFail(db, id, key);
  await deleteEntry(db, id);
}

/** The claims on this device that still exist, newest first. */
export async function listOwnEntries(
  db: D1Database,
  claims: { id: number; key: string }[],
): Promise<OwnEntry[]> {
  const found: OwnEntry[] = [];
  for (const claim of claims) {
    const entry = await findOwnedEntry(db, claim.id, claim.key);
    const view = entry ? await ownEntryView(db, entry.id) : null;
    if (view) found.push(view);
  }
  return found.sort((a, b) => b.id - a.id);
}

/**
 * A mentor reviews a claim. Approving ties it to a student record: the one the mentor chose, the
 * one already linked, or one matched (or created) from the name the student typed.
 */
export async function reviewHours(
  db: D1Database,
  id: number,
  status: Status,
  chosenStudentId: number | undefined,
): Promise<void> {
  const entry = await findEntry(db, id);
  if (!entry) return notFound();

  let studentId = entry.student_id;
  if (status === "approved") {
    if (chosenStudentId) {
      if (!(await studentExists(db, chosenStudentId))) badRequest("Student not found");
      studentId = chosenStudentId;
    } else if (studentId === null) {
      studentId = await findOrCreateStudent(db, entry.submitted_name);
    }
  }
  await reviewEntry(db, id, status, studentId);
}
