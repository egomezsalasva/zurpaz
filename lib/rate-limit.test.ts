import { describe, expect, it } from "vitest";
import {
  isQuotaOrBillingMessage,
  isRateLimitError,
  isRetryableRateLimit,
  isRetryableRateLimitError,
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

describe("quota / billing vs retryable 429", () => {
  it("detects OpenAI-style quota messages", () => {
    expect(
      isQuotaOrBillingMessage(
        "ChatGPT: You exceeded your current quota, please check your plan and billing details.",
      ),
    ).toBe(true);
    expect(isQuotaOrBillingMessage("ChatGPT: insufficient_quota")).toBe(true);
    expect(isQuotaOrBillingMessage("Perplexity: rate limit exceeded")).toBe(
      false,
    );
  });

  it("does not treat Neon plan-quota messages as engine billing", () => {
    expect(
      isQuotaOrBillingMessage(
        "Neon: project quota exceeded (DB unavailable until reset or upgrade).",
      ),
    ).toBe(false);
  });

  it("treats quota 429 / 402 as non-retryable", () => {
    expect(
      isRetryableRateLimit(
        429,
        "ChatGPT: You exceeded your current quota, please check your plan and billing details.",
      ),
    ).toBe(false);
    expect(isRetryableRateLimit(402, "ChatGPT: Payment required")).toBe(false);
    expect(isRetryableRateLimit(429, "Perplexity: Too many requests")).toBe(
      true,
    );
  });

  it("does not treat quota RateLimitError as retryable", () => {
    const quota = new RateLimitError(
      "ChatGPT: You exceeded your current quota, please check your plan and billing details.",
      60_000,
    );
    const transient = new RateLimitError(
      "Perplexity: Too many requests",
      15_000,
    );
    expect(isRetryableRateLimitError(quota)).toBe(false);
    expect(isRetryableRateLimitError(transient)).toBe(true);
  });
});
