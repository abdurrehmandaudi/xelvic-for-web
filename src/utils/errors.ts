import type { ApiErrorBody } from "@/types/api";

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string | string[]>;
  retryAfter: number | null;
  body: unknown;
  headers: Record<string, string>;

  constructor(message: string, options: {
    status?: number;
    code?: string;
    fields?: Record<string, string | string[]>;
    retryAfter?: number | null;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = options.status ?? 0;
    this.code = options.code ?? "request_failed";
    this.fields = options.fields ?? {};
    this.retryAfter = options.retryAfter ?? null;
    this.body = options.body;
    this.headers = options.headers ?? {};
  }
}

function parseRetryAfter(value?: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  return null;
}

function responseFields(value: unknown): Record<string, string | string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const fields: Record<string, string | string[]> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") fields[key] = entry;
    else if (Array.isArray(entry) && entry.every(item => typeof item === "string")) fields[key] = entry;
  }
  return fields;
}

export function errorFromResponse(status: number, body: unknown, retryAfter?: string | null): ApiError {
  const parsed = (body ?? {}) as ApiErrorBody;
  const detail = parsed.error;
  const code = typeof detail?.code === "string" && detail.code.trim()
    ? detail.code
    : status === 429 ? "throttled" : "request_failed";
  const fallback =
    code === "storage_unavailable"
      ? "Upload storage is temporarily unavailable. Please retry."
      : code === "unavailable"
      ? "The server is temporarily unavailable. Please retry."
      : status === 0
      ? "The server could not be reached."
      : status === 401
        ? "Your session has ended. Sign in again."
        : status === 403
          ? "You do not have access to this."
          : status === 404
            ? "That is not available on this server."
            : status === 429
              ? "Too many requests. Give it a moment."
              : status >= 500
                ? "The server had a problem. Try again."
                : "That request did not work.";
  /*
   * A bare `{"detail": "..."}` reads as the message too.
   *
   * Most refusals arrive inside the envelope, but a view that answers with its
   * own `Response({"detail": ...}, 400)` skips the exception handler that builds
   * it — `apps/verify/views.ApplyView` does exactly that for the rule its
   * service raises, and the sentence there ("Up to 5 documents, please.") is the
   * only thing on the response that says what to do about it. Dropping it in
   * favour of "That request did not work." would be this client throwing away an
   * answer the server took the trouble to write.
   */
  const bare = typeof parsed.detail === "string" ? parsed.detail : "";
  const message = typeof detail?.message === "string" && detail.message.trim() ? detail.message : bare || fallback;
  return new ApiError(message, {
    status,
    body,
    code,
    fields: responseFields(detail?.fields),
    retryAfter: parseRetryAfter(retryAfter),
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export function isMissingRoute(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 405);
}
