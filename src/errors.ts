import type { ContentfulStatusCode } from "hono/utils/http-status";

/** An error whose message is safe to show to the person using the app. */
export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (message: string): never => {
  throw new HttpError(400, message);
};

export const unauthorized = (message = "Please sign in"): never => {
  throw new HttpError(401, message);
};

export const forbidden = (message = "Only a mentor can do that"): never => {
  throw new HttpError(403, message);
};

export const notFound = (message = "Not found"): never => {
  throw new HttpError(404, message);
};

export const conflict = (message: string): never => {
  throw new HttpError(409, message);
};

export const tooManyRequests = (message: string): never => {
  throw new HttpError(429, message);
};
