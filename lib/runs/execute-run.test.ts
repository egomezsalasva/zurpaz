import { describe, expect, it, vi } from "vitest";
import type { BrandSettings } from "@/lib/brand/brand-fields";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import { RateLimitError } from "@/lib/rate-limit";
import { executeEngineRun } from "@/lib/runs/execute-run";

vi.mock("@/lib/runs/ask", () => ({
  askEngine: vi.fn(),
}));

vi.mock("@/lib/mentions", () => ({
  answerMentionsBrand: vi.fn(() => false),
}));

vi.mock("@/lib/brand/brand-fields", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/brand/brand-fields")>();
  return {
    ...actual,
    brandAliases: vi.fn(() => ["Acme"]),
  };
});

import { askEngine } from "@/lib/runs/ask";

const prompt: Prompt = {
  id: "p1",
  text: "Who makes widgets?",
  country: "US",
  language: "en",
  active: true,
};

const brand: BrandSettings = {
  companyName: "Acme",
  productNames: [],
  domains: ["acme.com"],
  competitors: [],
  color: null,
};

describe("executeEngineRun rate limits", () => {
  it("rethrows transient RateLimitError without persisting", async () => {
    vi.mocked(askEngine).mockRejectedValueOnce(
      new RateLimitError("Perplexity: rate limit exceeded", 60_000),
    );
    const persist = vi.fn();

    await expect(
      executeEngineRun({
        prompt,
        engine: "perplexity",
        sampleId: "s1",
        brand,
        persist,
      }),
    ).rejects.toBeInstanceOf(RateLimitError);

    expect(persist).not.toHaveBeenCalled();
  });

  it("persists quota/billing RateLimitError as failed (no retry)", async () => {
    vi.mocked(askEngine).mockRejectedValueOnce(
      new RateLimitError(
        "ChatGPT: You exceeded your current quota, please check your plan and billing details.",
        60_000,
      ),
    );
    const persist = vi.fn();

    const run = await executeEngineRun({
      prompt,
      engine: "chatgpt",
      sampleId: "s1",
      brand,
      persist,
    });

    expect(run.status).toBe("failed");
    expect(run.error).toMatch(/quota/i);
    expect(persist).toHaveBeenCalledOnce();
  });

  it("persists other failures as failed runs", async () => {
    vi.mocked(askEngine).mockRejectedValueOnce(
      new Error("Perplexity timed out."),
    );
    const persist = vi.fn();

    const run = await executeEngineRun({
      prompt,
      engine: "perplexity",
      sampleId: "s1",
      brand,
      persist,
    });

    expect(run.status).toBe("failed");
    expect(run.error).toContain("timed out");
    expect(persist).toHaveBeenCalledOnce();
  });
});
