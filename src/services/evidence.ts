import { activityExists } from "../db/activities";
import { createEvidence } from "../db/evidence";
import { badRequest, notFound } from "../errors";
import { toBase64 } from "../lib/base64";
import { parseWith } from "../lib/validate";
import { EVIDENCE_MIME_TYPES, MAX_EVIDENCE_BYTES } from "../shared/constants";
import { evidenceForm } from "../shared/schemas";

/** Validates an uploaded file and stores it against an activity. Returns the new evidence id. */
export async function attachEvidence(
  db: D1Database,
  activityId: number,
  request: Request,
): Promise<number> {
  if (!(await activityExists(db, activityId))) notFound("Activity not found");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return badRequest("Send a form with a file");
  }

  const file = form.get("file");
  if (!file || typeof file === "string") return badRequest("Choose a file");
  if (file.size > MAX_EVIDENCE_BYTES) {
    badRequest(
      "That file is over 1.4 MB. Photos are shrunk by the app. For a large PDF, shrink it first.",
    );
  }
  if (!EVIDENCE_MIME_TYPES.includes(file.type)) {
    badRequest("Allowed files: photos (JPEG, PNG, WebP, GIF), PDF, Word .docx and text");
  }

  const fields = parseWith(evidenceForm, {
    kind: form.get("kind"),
    title: form.get("title") || file.name,
  });
  return createEvidence(db, {
    activityId,
    kind: fields.kind,
    title: fields.title,
    filename: file.name.slice(0, 120),
    mime: file.type,
    sizeBytes: file.size,
    dataBase64: toBase64(await file.arrayBuffer()),
  });
}
