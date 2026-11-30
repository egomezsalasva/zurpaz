const DEFAULT_RETRY_AFTER_MS = 60_000;

/** Thrown when an engine API returns a transient HTTP 429 (not quota/billing). */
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

/**
 * Provider quota / billing failures must not be retried or block sibling
 * engines, later prompts, or autorun finalize.
 */
export function isQuotaOrBillingMessage(message: string): boolean {
  // Neon plan caps use the Neon: prefix — not engine billing.
  if (/^Neon:/i.test(message.trim())) return false;
  return /insufficient[_\s-]?quota|exceeded your current quota|quota[_\s-]?exceeded|billing_not_active|\bbilling\b|payment required|check your plan|spend limit|out of credits|insufficient credits|credit balance/i.test(
    message,
  );
}

/** True rate limit (retryable) vs quota/billing disguised as 429. */
export function isRetryableRateLimit(status: number, message: string): boolean {
  if (status === 402) return false;
  if (status === 403 && isQuotaOrBillingMessage(message)) return false;
  if (status !== 429) return false;
  return !isQuotaOrBillingMessage(message);
}

export function isRetryableRateLimitError(
  error: unknown,
): error is RateLimitError {
  return isRateLimitError(error) && !isQuotaOrBillingMessage(error.message);
}
