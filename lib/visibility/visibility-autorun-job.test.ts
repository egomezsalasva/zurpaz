import { describe, expect, it } from "vitest";
import { enginesPoisonedByPayment } from "@/lib/visibility/visibility-autorun-job";

describe("enginesPoisonedByPayment", () => {
  it("scrubs an engine when any row failed for payment/quota", () => {
    expect(
      enginesPoisonedByPayment([
        { engine: "chatgpt", status: "ok", error: "" },
        { engine: "chatgpt", status: "ok", error: "" },
        {
          engine: "chatgpt",
          status: "failed",
          error:
            "ChatGPT: You exceeded your current quota, please check your plan and billing details.",
        },
        { engine: "perplexity", status: "ok", error: "" },
        { engine: "gemini", status: "ok", error: "" },
      ]),
    ).toEqual(["chatgpt"]);
  });

  it("does not scrub engines with non-payment failures", () => {
    expect(
      enginesPoisonedByPayment([
        { engine: "chatgpt", status: "failed", error: "ChatGPT timed out." },
        { engine: "perplexity", status: "ok", error: "" },
        { engine: "gemini", status: "failed", error: "Gemini returned 500." },
      ]),
    ).toEqual([]);
  });

  it("can scrub multiple engines", () => {
    expect(
      enginesPoisonedByPayment([
        {
          engine: "chatgpt",
          status: "failed",
          error: "ChatGPT: insufficient_quota",
        },
        {
          engine: "perplexity",
          status: "failed",
          error: "Perplexity: payment required",
        },
        { engine: "gemini", status: "ok", error: "" },
      ]),
    ).toEqual(["chatgpt", "perplexity"]);
  });

  it("ignores unknown engines", () => {
    expect(
      enginesPoisonedByPayment([
        {
          engine: "claude",
          status: "failed",
          error: "insufficient_quota",
        },
      ]),
    ).toEqual([]);
  });
});
