import type { EvidenceKind } from "../shared/constants";
import { deleteRow, first, insert } from "./client";

// Files are stored in D1 as base64 for now. When they move to R2 only this module changes:
// keep the same function signatures and swap the `data_b64` column for an R2 object key.

export interface NewEvidence {
  activityId: number;
  kind: EvidenceKind;
  title: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  dataBase64: string;
}

export const createEvidence = (db: D1Database, file: NewEvidence): Promise<number> =>
  insert(
    db,
    "INSERT INTO evidence(activity_id, kind, title, filename, mime, size_bytes, data_b64) VALUES (?,?,?,?,?,?,?)",
    file.activityId,
    file.kind,
    file.title,
    file.filename,
    file.mime,
    file.sizeBytes,
    file.dataBase64,
  );

export interface StoredFile {
  mime: string;
  filename: string;
  data_b64: string;
}

export const findEvidenceFile = (db: D1Database, id: number): Promise<StoredFile | null> =>
  first<StoredFile>(db, "SELECT mime, filename, data_b64 FROM evidence WHERE id = ?", id);

export const deleteEvidence = (db: D1Database, id: number): Promise<void> =>
  deleteRow(db, "evidence", id);
