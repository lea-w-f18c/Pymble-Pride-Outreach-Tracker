import type { Fields, WritableTable } from "./client";
import { deleteRow, insertRow, updateRow } from "./client";

/**
 * Calendar events, workshop tasks and 3D print jobs are plain lists with identical handling, so
 * they share one set of functions keyed by this table.
 */
export const PLANNER_TABLES = {
  calendar: "calendar_events",
  tasks: "tasks",
  prints: "print_jobs",
} as const satisfies Record<string, WritableTable>;

export type PlannerKind = keyof typeof PLANNER_TABLES;

export const createPlannerItem = (
  db: D1Database,
  kind: PlannerKind,
  fields: Fields,
): Promise<number> => insertRow(db, PLANNER_TABLES[kind], fields);

export const updatePlannerItem = (
  db: D1Database,
  kind: PlannerKind,
  id: number,
  fields: Fields,
): Promise<void> => updateRow(db, PLANNER_TABLES[kind], id, fields);

export const deletePlannerItem = (db: D1Database, kind: PlannerKind, id: number): Promise<void> =>
  deleteRow(db, PLANNER_TABLES[kind], id);
