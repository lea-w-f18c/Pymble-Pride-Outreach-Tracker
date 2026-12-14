import { beforeAll, describe, expect, it } from "vitest";
import { MAX_EVIDENCE_BYTES } from "../src/shared/constants";
import type { Snapshot } from "../src/shared/types";
import { call, createActivity, signInBoth, type Session } from "./helpers";

let session: Session;

beforeAll(async () => {
  session = await signInBoth();
});

const upload = (
  activityId: number,
  file: File | string | null,
  fields: Record<string, string> = {},
) => {
  const form = new FormData();
  if (file !== null) form.set("file", file);
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return call<{ id: number; error?: string }>(`/api/activities/${String(activityId)}/evidence`, {
    method: "POST",
    token: session.impact,
    form,
  });
};

const png = () =>
  new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "photo.png", { type: "image/png" });

describe("evidence uploads", () => {
  it("stores a file and serves back the same bytes", async () => {
    const activity = await createActivity(session.impact);
    const reply = await upload(activity, png(), { kind: "Photo", title: "Stall setup" });
    expect(reply.status).toBe(201);

    const data = await call<Snapshot>("/api/data", { token: session.impact });
    const item = data.body.activities.find((a) => a.id === activity)?.evidence[0];
    expect(item).toMatchObject({
      kind: "Photo",
      title: "Stall setup",
      filename: "photo.png",
      mime: "image/png",
      size_bytes: 8,
    });

    const response = await call<string>(`/api/evidence/${String(reply.body.id)}/file`, {
      token: session.impact,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Content-Disposition")).toBe('inline; filename="photo.png"');
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("downloads documents instead of showing them, and cleans odd file names", async () => {
    const activity = await createActivity(session.impact);
    const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const file = new File(["letter"], "thank you (letter) & co.docx", { type: docx });
    const reply = await upload(activity, file, { kind: "Letter" });

    const download = await call(`/api/evidence/${String(reply.body.id)}/file`, {
      token: session.impact,
    });
    expect(download.headers.get("Content-Disposition")).toBe(
      'attachment; filename="thank you _letter_ _ co.docx"',
    );
  });

  it("falls back to the file name for the title and to Document for the kind", async () => {
    const activity = await createActivity(session.impact);
    await upload(activity, png(), { kind: "Nonsense" });
    const data = await call<Snapshot>("/api/data", { token: session.impact });
    expect(data.body.activities.find((a) => a.id === activity)?.evidence[0]).toMatchObject({
      kind: "Document",
      title: "photo.png",
    });
  });

  it("rejects files that are missing, too big or the wrong type", async () => {
    const activity = await createActivity(session.impact);
    const tooBig = new File([new Uint8Array(MAX_EVIDENCE_BYTES + 1)], "big.png", {
      type: "image/png",
    });
    const exe = new File(["MZ"], "run.exe", { type: "application/x-msdownload" });

    expect((await upload(activity, null)).body.error).toBe("Choose a file");
    expect((await upload(activity, "just text")).body.error).toBe("Choose a file");
    expect((await upload(activity, tooBig)).body.error).toMatch(/over 1\.4 MB/);
    expect((await upload(activity, exe)).body.error).toMatch(/Allowed files/);
  });

  it("answers 404 for an activity that does not exist and 400 for a body that is not a form", async () => {
    expect((await upload(424242, png())).status).toBe(404);
    const activity = await createActivity(session.impact);
    const reply = await call<{ error: string }>(`/api/activities/${String(activity)}/evidence`, {
      method: "POST",
      token: session.impact,
      body: { not: "a form" },
    });
    expect(reply.status).toBe(400);
    expect(reply.body.error).toBe("Send a form with a file");
  });

  it("lets only a mentor delete evidence", async () => {
    const activity = await createActivity(session.impact);
    const { body } = await upload(activity, png());
    const path = `/api/evidence/${String(body.id)}`;

    expect((await call(path, { method: "DELETE", token: session.impact })).status).toBe(403);
    expect((await call(path, { method: "DELETE", token: session.mentor })).status).toBe(200);
    expect((await call(`${path}/file`, { token: session.impact })).status).toBe(404);
  });

  it("needs sign-in to view a file", async () => {
    expect((await call("/api/evidence/1/file")).status).toBe(401);
  });
});
