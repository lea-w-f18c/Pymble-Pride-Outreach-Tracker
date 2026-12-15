import type { z } from "zod";
import { isUniqueViolation } from "../db/client";
import { findActiveStudent } from "../db/students";
import {
  createUser,
  deleteUserSessions,
  findUserById,
  listUsers,
  studentHasUser,
  updateUser,
  type StoredUser,
} from "../db/users";
import { deleteRow } from "../db/client";
import type { AuthUser, Bindings } from "../env";
import { badRequest, conflict, forbidden, notFound, unauthorized } from "../errors";
import { hashPassword, verifyPassword } from "../lib/password";
import { ADMIN_LEVEL, LIMITS } from "../shared/constants";
import type { changePasswordBody, createUserBody, updateUserBody } from "../shared/schemas";
import type { UserSummary } from "../shared/types";
import { assertNotLimited, recordUse } from "./rateLimit";

type CreateInput = z.output<typeof createUserBody>;
type UpdateInput = z.output<typeof updateUserBody>;
type PasswordInput = z.output<typeof changePasswordBody>;

/**
 * Who may change or remove an account:
 * - nobody manages themselves here (they use My account);
 * - super admins are untouchable by anyone else, including other super admins;
 * - admins can only be managed by a super admin;
 * - everyone else can be managed by any admin.
 */
function canManage(actor: AuthUser, target: { id: number; admin_level: number }): boolean {
  if (target.id === actor.id) return false;
  if (target.admin_level >= ADMIN_LEVEL.super) return false;
  if (target.admin_level === ADMIN_LEVEL.admin) return actor.adminLevel >= ADMIN_LEVEL.super;
  return true;
}

function assertCanManage(actor: AuthUser, target: StoredUser): void {
  if (target.id === actor.id) forbidden("Use My account to change your own password");
  if (target.admin_level >= ADMIN_LEVEL.super) {
    forbidden("A super admin can only be changed by themselves");
  }
  if (!canManage(actor, target)) forbidden("Only a super admin can manage another admin");
}

export async function listAccounts(db: D1Database, actor: AuthUser): Promise<UserSummary[]> {
  const rows = await listUsers(db);
  return rows.map((r) => ({ ...r, manageable: canManage(actor, r) }));
}

/** A student account must be tied to one member, and a member can have only one account. */
async function checkMember(db: D1Database, role: string, studentId: number | null | undefined) {
  if (role === "student" && !studentId) badRequest("Choose which member this account is for");
  if (!studentId) return;
  if (!(await findActiveStudent(db, studentId))) badRequest("Member not found");
  if (await studentHasUser(db, studentId)) conflict("That member already has an account");
}

export async function addAccount(env: Bindings, actor: AuthUser, input: CreateInput) {
  const level = input.admin_level ?? ADMIN_LEVEL.none;
  if (level > ADMIN_LEVEL.none && actor.adminLevel < ADMIN_LEVEL.super) {
    forbidden("Only a super admin can make someone an admin");
  }
  await checkMember(env.DB, input.role, input.student_id);
  try {
    return await createUser(env.DB, {
      username: input.username,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      adminLevel: level,
      studentId: input.student_id ?? null,
    });
  } catch (error) {
    if (isUniqueViolation(error)) return conflict("That username is already taken");
    throw error;
  }
}

export async function changeAccount(
  env: Bindings,
  actor: AuthUser,
  id: number,
  input: UpdateInput,
): Promise<void> {
  const target = (await findUserById(env.DB, id)) ?? notFound("Account not found");
  assertCanManage(actor, target);

  if (input.admin_level !== undefined && input.admin_level !== target.admin_level) {
    if (actor.adminLevel < ADMIN_LEVEL.super)
      forbidden("Only a super admin can change who is an admin");
  }
  const role = input.role ?? target.role;
  const studentId = input.student_id === undefined ? target.student_id : input.student_id;
  if (role === "student" && !studentId) badRequest("Choose which member this account is for");
  if (studentId && studentId !== target.student_id) {
    await checkMember(env.DB, role, studentId);
  }

  try {
    await updateUser(env.DB, id, {
      ...(input.username === undefined ? {} : { username: input.username }),
      ...(input.role === undefined ? {} : { role: input.role }),
      ...(input.admin_level === undefined ? {} : { adminLevel: input.admin_level }),
      ...(input.student_id === undefined ? {} : { studentId: input.student_id }),
      ...(input.password === undefined ? {} : { passwordHash: await hashPassword(input.password) }),
    });
  } catch (error) {
    if (isUniqueViolation(error)) return conflict("That username is already taken");
    throw error;
  }
  // A new password signs that person out everywhere.
  if (input.password !== undefined) await deleteUserSessions(env.DB, id);
}

export async function removeAccount(db: D1Database, actor: AuthUser, id: number): Promise<void> {
  const target = (await findUserById(db, id)) ?? notFound("Account not found");
  assertCanManage(actor, target);
  await deleteRow(db, "users", id);
}

/** Everyone can change their own password, if they know the current one. */
export async function changeOwnPassword(
  env: Bindings,
  actor: AuthUser,
  caller: string,
  currentTokenHash: string,
  input: PasswordInput,
): Promise<void> {
  await assertNotLimited(
    env.DB,
    caller,
    "login",
    LIMITS.login,
    "Too many wrong attempts. Try again in 10 minutes.",
  );
  const me = (await findUserById(env.DB, actor.id)) ?? unauthorized();
  if (!(await verifyPassword(input.current_password, me.password_hash))) {
    await recordUse(env.DB, caller, "login");
    return badRequest("Your current password is not right");
  }
  await updateUser(env.DB, me.id, { passwordHash: await hashPassword(input.new_password) });
  // Other devices are signed out; this one stays signed in.
  await deleteUserSessions(env.DB, me.id, currentTokenHash);
}
