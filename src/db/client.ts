/** Thin typed helpers over D1. All SQL in this app goes through prepared, bound statements. */

export type Param = string | number | null;

export const prepare = (db: D1Database, sql: string, ...params: Param[]): D1PreparedStatement =>
  db.prepare(sql).bind(...params);

export async function all<T>(db: D1Database, sql: string, ...params: Param[]): Promise<T[]> {
  const result = await prepare(db, sql, ...params).all<T>();
  return result.results;
}

export const first = <T>(db: D1Database, sql: string, ...params: Param[]): Promise<T | null> =>
  prepare(db, sql, ...params).first<T>();

export async function run(db: D1Database, sql: string, ...params: Param[]): Promise<void> {
  await prepare(db, sql, ...params).run();
}

/** Runs an INSERT and returns the new row's id. */
export async function insert(db: D1Database, sql: string, ...params: Param[]): Promise<number> {
  const result = await prepare(db, sql, ...params).run();
  return result.meta.last_row_id;
}

export const placeholders = (count: number): string => Array(count).fill("?").join(",");

/**
 * Tables the generic row helpers may touch. Table and column names are interpolated into SQL,
 * so they must only ever come from code, never from a request. Column names come from Zod
 * schemas, which strip unknown keys.
 */
export type WritableTable =
  "activities" | "helped_teams" | "calendar_events" | "tasks" | "print_jobs" | "users";

export type Fields = Record<string, Param>;

export async function insertRow(
  db: D1Database,
  table: WritableTable,
  fields: Fields,
): Promise<number> {
  const columns = Object.keys(fields);
  return insert(
    db,
    `INSERT INTO ${table}(${columns.join(",")}) VALUES (${placeholders(columns.length)})`,
    ...Object.values(fields),
  );
}

export async function updateRow(
  db: D1Database,
  table: WritableTable,
  id: number,
  fields: Fields,
): Promise<void> {
  const columns = Object.keys(fields);
  if (columns.length === 0) return;
  await run(
    db,
    `UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
    ...Object.values(fields),
    id,
  );
}

export async function deleteRow(
  db: D1Database,
  table: WritableTable | "activity_groups" | "students" | "teams" | "evidence" | "hour_entries",
  id: number,
): Promise<void> {
  await run(db, `DELETE FROM ${table} WHERE id = ?`, id);
}

export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Error && /UNIQUE constraint failed/i.test(error.message);

/** Removes undefined keys, so optional request fields do not overwrite columns. */
export function definedFields(input: Record<string, Param | undefined>): Fields {
  return Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as Fields;
}
