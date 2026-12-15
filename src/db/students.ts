import { all, deleteRow, first, insert } from "./client";

/** Registered, active members in name order: what the name picker offers. */
export const listPickableStudents = (db: D1Database): Promise<{ id: number; name: string }[]> =>
  all<{ id: number; name: string }>(
    db,
    "SELECT id, name FROM students WHERE active = 1 ORDER BY name COLLATE NOCASE",
  );

export const findActiveStudent = (
  db: D1Database,
  id: number,
): Promise<{ id: number; name: string } | null> =>
  first<{ id: number; name: string }>(
    db,
    "SELECT id, name FROM students WHERE id = ? AND active = 1",
    id,
  );

export const studentExists = async (db: D1Database, id: number): Promise<boolean> =>
  (await first(db, "SELECT id FROM students WHERE id = ?", id)) !== null;

/** Throws a unique-constraint error if a student with the same name (any case) exists. */
export const createStudent = (db: D1Database, name: string): Promise<number> =>
  insert(db, "INSERT INTO students(name, name_key) VALUES (?,?)", name, name.toLowerCase());

/** Finds the student whose name matches (ignoring case), or creates them. */
export async function findOrCreateStudent(db: D1Database, rawName: string): Promise<number> {
  const name = rawName.trim();
  const existing = await first<{ id: number }>(
    db,
    "SELECT id FROM students WHERE name_key = ?",
    name.toLowerCase(),
  );
  return existing?.id ?? createStudent(db, name);
}

export const deleteStudent = (db: D1Database, id: number): Promise<void> =>
  deleteRow(db, "students", id);
