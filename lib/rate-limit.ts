const DEFAULT_RETRY_AFTER_MS = 60_000;

/** Thrown when an engine API returns HTTP 429. */
export class RateLimitError extends Error {
  readonly retryAfterMs: number;

  constructor(message: string, retryAfterMs = DEFAULT_RETRY_AFTER_MS) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterMs = Math.max(1_000, retryAfterMs);
  }
}

/** Parse `Retry-After` (seconds or HTTP date) into a delay in ms. */
export function parseRetryAfterMs(
  header: string | null,
  fallbackMs = DEFAULT_RETRY_AFTER_MS,
): number {
  if (!header) return fallbackMs;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.max(1_000, Number(trimmed) * 1_000);
  }
  const when = Date.parse(trimmed);
  if (!Number.isNaN(when)) {
    return Math.max(1_000, when - Date.now());
  }
  return fallbackMs;
}

export function isRateLimitError(error: unknown): error is RateLimitError {
  return error instanceof RateLimitError;
}
