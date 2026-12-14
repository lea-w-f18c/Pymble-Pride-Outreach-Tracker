import type { z } from "zod";
import { HttpError } from "../errors";

export function parseWith<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? "That request was not valid");
  }
  return result.data;
}

/** Reads the JSON body and validates it. Anything wrong becomes a 400 with a readable message. */
export async function parseBody<S extends z.ZodType>(
  c: { req: { json(): Promise<unknown> } },
  schema: S,
): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, "Send JSON");
  }
  return parseWith(schema, raw);
}

/** Reads a numeric path parameter such as the 12 in /activities/12. */
export function idParam(c: { req: { param(name: string): string } }, name = "id"): number {
  return Number(c.req.param(name));
}
