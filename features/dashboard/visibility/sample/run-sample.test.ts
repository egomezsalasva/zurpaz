import { describe, expect, it } from "vitest";
import {
  remainingJobsForSample,
  sampleAttemptsComplete,
} from "@/features/dashboard/visibility/sample/run-sample";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import type { Engine, Run } from "@/lib/runs/run-fields";

function prompt(id: string): Prompt {
  return {
    id,
    text: `Prompt ${id}`,
    country: "US",
    language: "en",
    active: true,
  };
}

function run(partial: {
  id: string;
  promptId: string;
  engine: Engine;
  sampleId: string;
  status?: Run["status"];
}): Run {
  return {
    promptText: "prompt",
    country: "US",
    language: "en",
    answer: "answer",
    citations: [],
    mentioned: true,
    searched: true,
    model: "demo",
    createdAt: "2026-11-01T10:00:00.000Z",
    error: "",
    costUsd: null,
    costSource: null,
    feeUsd: null,
    potentialCompetitors: null,
    status: "ok",
    ...partial,
  };
}

describe("remainingJobsForSample", () => {
  const prompts = [prompt("p1"), prompt("p2")];

  it("returns all engines when the sample has no ok runs", () => {
    expect(remainingJobsForSample(prompts, [], "s1")).toEqual([
      { prompt: prompts[0], engines: ["chatgpt", "perplexity", "gemini"] },
      { prompt: prompts[1], engines: ["chatgpt", "perplexity", "gemini"] },
    ]);
  });

  it("omits engines that already succeeded for the sample", () => {
    const runs = [
      run({ id: "1", promptId: "p1", engine: "chatgpt", sampleId: "s1" }),
      run({ id: "2", promptId: "p1", engine: "gemini", sampleId: "s1" }),
    ];
    expect(remainingJobsForSample([prompts[0]!], runs, "s1")).toEqual([
      { prompt: prompts[0], engines: ["perplexity"] },
    ]);
  });

  it("ignores failed runs and other samples", () => {
    const runs = [
      run({
        id: "1",
        promptId: "p1",
        engine: "chatgpt",
        sampleId: "s1",
        status: "failed",
      }),
      run({ id: "2", promptId: "p1", engine: "perplexity", sampleId: "s2" }),
    ];
    expect(remainingJobsForSample([prompts[0]!], runs, "s1")).toEqual([
      {
        prompt: prompts[0],
        engines: ["chatgpt", "perplexity", "gemini"],
      },
    ]);
  });
});

describe("sampleAttemptsComplete", () => {
  const prompts = [prompt("p1")];

  it("is false with no active prompts", () => {
    expect(sampleAttemptsComplete([], [], "s1")).toBe(false);
  });

  it("is false until every prompt×engine was attempted", () => {
    const runs = [
      run({ id: "1", promptId: "p1", engine: "chatgpt", sampleId: "s1" }),
      run({ id: "2", promptId: "p1", engine: "perplexity", sampleId: "s1" }),
    ];
    expect(sampleAttemptsComplete(prompts, runs, "s1")).toBe(false);
  });

  it("counts failed attempts as complete", () => {
    const runs = [
      run({ id: "1", promptId: "p1", engine: "chatgpt", sampleId: "s1" }),
      run({ id: "2", promptId: "p1", engine: "perplexity", sampleId: "s1" }),
      run({
        id: "3",
        promptId: "p1",
        engine: "gemini",
        sampleId: "s1",
        status: "failed",
      }),
    ];
    expect(sampleAttemptsComplete(prompts, runs, "s1")).toBe(true);
  });
});
