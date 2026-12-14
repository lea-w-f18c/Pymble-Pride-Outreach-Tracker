/** Low-level fetch wrapper for the Worker's JSON API. Screens use `client` (see client.ts). */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface AuthHooks {
  getToken: () => string | null;
  /** Called when the server says the saved sign-in is no longer valid. */
  onExpired: () => void;
}

let hooks: AuthHooks = { getToken: () => null, onExpired: () => undefined };

export function configureApi(next: AuthHooks): void {
  hooks = next;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  form?: FormData;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {};
  const token = hooks.getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  try {
    return await fetch(path, { method: options.method ?? "GET", headers, body });
  } catch {
    throw new ApiError("Cannot reach the server. Check your internet connection.", 0);
  }
}

async function failFrom(response: Response, path: string): Promise<never> {
  const data = (await response.json().catch(() => ({}))) as { error?: unknown };
  if (response.status === 401 && hooks.getToken() && path !== "/api/login") {
    hooks.onExpired();
    throw new ApiError("Your sign-in ended. Please sign in again.", 401);
  }
  const message = typeof data.error === "string" ? data.error : "Something went wrong";
  throw new ApiError(message, response.status);
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);
  if (!response.ok) return failFrom(response, path);
  return (await response.json()) as T;
}

/** Fetches a file (evidence, CSV) with the sign-in header attached. */
export async function requestBlob(path: string): Promise<Blob> {
  const response = await send(path, {});
  if (!response.ok) return failFrom(response, path);
  return response.blob();
}
