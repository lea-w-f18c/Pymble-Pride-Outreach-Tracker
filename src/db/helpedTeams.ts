import type { Fields } from "./client";
import { deleteRow, first, insertRow, updateRow } from "./client";

export interface StoredHelpedTeam {
  id: number;
  program: string;
  number: string;
  name: string;
  location_text: string | null;
  lat: number | null;
  lng: number | null;
  geocoded_at: string | null;
  contact_email: string | null;
  notes: string | null;
}

export const findHelpedTeam = (db: D1Database, id: number): Promise<StoredHelpedTeam | null> =>
  first<StoredHelpedTeam>(db, "SELECT * FROM helped_teams WHERE id = ?", id);

export const createHelpedTeam = (db: D1Database, fields: Fields): Promise<number> =>
  insertRow(db, "helped_teams", fields);

export const updateHelpedTeam = (db: D1Database, id: number, fields: Fields): Promise<void> =>
  updateRow(db, "helped_teams", id, fields);

export const deleteHelpedTeam = (db: D1Database, id: number): Promise<void> =>
  deleteRow(db, "helped_teams", id);
