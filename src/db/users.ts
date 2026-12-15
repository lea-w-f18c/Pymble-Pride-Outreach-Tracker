import type { Role } from "../shared/constants";
import { all, first, insert, run, definedFields, updateRow } from "./client";

export interface StoredUser {
  id: number;
  username: string;
  password_hash: string;
  role: Role;
  admin_level: number;
  student_id: number | null;
}

export interface UserListRow {
  id: number;
  username: string;
  role: Role;
  admin_level: number;
  student_id: number | null;
  student_name: string | null;
}

const COLUMNS = "id, username, password_hash, role, admin_level, student_id";

export const findUserByUsername = (db: D1Database, username: string): Promise<StoredUser | null> =>
  first<StoredUser>(
    db,
    `SELECT ${COLUMNS} FROM users WHERE username_key = ?`,
    username.toLowerCase(),
  );

export const findUserById = (db: D1Database, id: number): Promise<StoredUser | null> =>
  first<StoredUser>(db, `SELECT ${COLUMNS} FROM users WHERE id = ?`, id);

export const listUsers = (db: D1Database): Promise<UserListRow[]> =>
  all<UserListRow>(
    db,
    `SELECT u.id, u.username, u.role, u.admin_level, u.student_id, s.name AS student_name
     FROM users u LEFT JOIN students s ON s.id = u.student_id
     ORDER BY u.admin_level DESC, u.username_key`,
  );

export async function countSuperAdmins(db: D1Database): Promise<number> {
  const row = await first<{ n: number }>(
    db,
    "SELECT COUNT(*) AS n FROM users WHERE admin_level = 2",
  );
  return row?.n ?? 0;
}

/** Whether a member already has an account. */
export async function studentHasUser(db: D1Database, studentId: number): Promise<boolean> {
  return (await first(db, "SELECT id FROM users WHERE student_id = ?", studentId)) !== null;
}

/** Throws a unique-constraint error if the username (any case) is taken. */
export const createUser = (
  db: D1Database,
  user: {
    username: string;
    passwordHash: string;
    role: Role;
    adminLevel: number;
    studentId: number | null;
  },
): Promise<number> =>
  insert(
    db,
    `INSERT INTO users(username, username_key, password_hash, role, admin_level, student_id)
     VALUES (?,?,?,?,?,?)`,
    user.username,
    user.username.toLowerCase(),
    user.passwordHash,
    user.role,
    user.adminLevel,
    user.studentId,
  );

export const updateUser = (
  db: D1Database,
  id: number,
  change: {
    username?: string;
    role?: Role;
    adminLevel?: number;
    passwordHash?: string;
    studentId?: number | null;
  },
): Promise<void> =>
  updateRow(
    db,
    "users",
    id,
    definedFields({
      username: change.username,
      username_key: change.username?.toLowerCase(),
      role: change.role,
      admin_level: change.adminLevel,
      password_hash: change.passwordHash,
      student_id: change.studentId,
    }),
  );

export const deleteUserSessions = (
  db: D1Database,
  userId: number,
  exceptHash = "",
): Promise<void> =>
  run(db, "DELETE FROM auth_sessions WHERE user_id = ? AND token_hash != ?", userId, exceptHash);
