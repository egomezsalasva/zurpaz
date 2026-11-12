import { describe, expect, it } from "vitest";
import {
  isRateLimitError,
  parseRetryAfterMs,
  RateLimitError,
} from "@/lib/rate-limit";

describe("parseRetryAfterMs", () => {
  it("defaults when header is missing", () => {
    expect(parseRetryAfterMs(null)).toBe(60_000);
  });

  it("parses delay-seconds", () => {
    expect(parseRetryAfterMs("30")).toBe(30_000);
  });

  it("parses HTTP-date relative to now", () => {
    const when = new Date(Date.now() + 45_000).toUTCString();
    const ms = parseRetryAfterMs(when);
    expect(ms).toBeGreaterThanOrEqual(40_000);
    expect(ms).toBeLessThanOrEqual(50_000);
  });

  it("falls back on garbage", () => {
    expect(parseRetryAfterMs("soon")).toBe(60_000);
  });
});

describe("RateLimitError", () => {
  it("is detected by isRateLimitError", () => {
    const error = new RateLimitError("Perplexity returned 429.", 15_000);
    expect(isRateLimitError(error)).toBe(true);
    expect(error.retryAfterMs).toBe(15_000);
    expect(isRateLimitError(new Error("nope"))).toBe(false);
  });

  it("clamps retry delay to at least 1s", () => {
    expect(new RateLimitError("x", 100).retryAfterMs).toBe(1_000);
  });
});
