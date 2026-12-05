import { describe, expect, it } from "vitest";
import type { Engine, Run } from "@/lib/runs/run-fields";
import {
  failedCount,
  formatShare,
  samplesOf,
  shareOf,
} from "@/lib/visibility/visibility";

function run(
  partial: Partial<Run> &
    Pick<Run, "id" | "engine" | "sampleId" | "createdAt"> & {
      status?: Run["status"];
      mentioned?: boolean;
    },
): Run {
  return {
    promptId: "p1",
    promptText: "prompt",
    country: "US",
    language: "en",
    status: "ok",
    answer: "answer",
    citations: [],
    mentioned: false,
    searched: true,
    model: "demo",
    error: "",
    costUsd: 0.01,
    costSource: "billed",
    feeUsd: 0,
    potentialCompetitors: null,
    ...partial,
  };
}

describe("shareOf", () => {
  const runs = [
    run({
      id: "1",
      engine: "chatgpt",
      sampleId: "s1",
      createdAt: "2026-11-01T10:00:00.000Z",
      mentioned: true,
    }),
    run({
      id: "2",
      engine: "chatgpt",
      sampleId: "s1",
      createdAt: "2026-11-01T10:00:01.000Z",
      mentioned: false,
    }),
    run({
      id: "3",
      engine: "gemini",
      sampleId: "s1",
      createdAt: "2026-11-01T10:00:02.000Z",
      mentioned: true,
    }),
    run({
      id: "4",
      engine: "chatgpt",
      sampleId: "s1",
      createdAt: "2026-11-01T10:00:03.000Z",
      status: "failed",
      mentioned: true,
    }),
  ];

  it("counts overall ok mentions", () => {
    expect(shareOf(runs)).toEqual({ mentioned: 2, total: 3 });
  });

  it("scopes to one engine", () => {
    expect(shareOf(runs, "chatgpt")).toEqual({ mentioned: 1, total: 2 });
  });
});

describe("formatShare", () => {
  it("formats whole and fractional percents", () => {
    expect(formatShare({ mentioned: 1, total: 2 })).toBe("50%");
    expect(formatShare({ mentioned: 1, total: 3 })).toBe("33.3%");
  });

  it("shows a dash with no answers", () => {
    expect(formatShare({ mentioned: 0, total: 0 })).toBe("—");
  });
});

describe("failedCount", () => {
  it("counts failed runs only", () => {
    expect(
      failedCount([
        run({
          id: "1",
          engine: "chatgpt",
          sampleId: "s1",
          createdAt: "2026-11-01T10:00:00.000Z",
          status: "ok",
        }),
        run({
          id: "2",
          engine: "chatgpt",
          sampleId: "s1",
          createdAt: "2026-11-01T10:00:01.000Z",
          status: "failed",
        }),
      ]),
    ).toBe(1);
  });
});

describe("samplesOf", () => {
  it("groups stamped runs and aggregates per engine", () => {
    const engines: Engine[] = ["chatgpt", "perplexity", "gemini"];
    const runs = engines.flatMap((engine, index) => [
      run({
        id: `${engine}-ok`,
        engine,
        sampleId: "s1",
        createdAt: `2026-11-01T10:00:0${index}.000Z`,
        mentioned: engine !== "gemini",
      }),
      run({
        id: `${engine}-miss`,
        engine,
        sampleId: "s1",
        createdAt: `2026-11-01T10:00:1${index}.000Z`,
        mentioned: false,
      }),
    ]);

    const samples = samplesOf(runs);
    expect(samples).toHaveLength(1);
    expect(samples[0]?.sampleId).toBe("s1");
    expect(samples[0]?.chatgpt).toMatchObject({
      calls: 2,
      mentioned: 1,
      total: 2,
    });
    expect(samples[0]?.perplexity).toMatchObject({
      calls: 2,
      mentioned: 1,
      total: 2,
    });
    expect(samples[0]?.gemini).toMatchObject({
      calls: 2,
      mentioned: 0,
      total: 2,
    });
  });

  it("orders samples by startedAt", () => {
    const runs = [
      run({
        id: "later",
        engine: "chatgpt",
        sampleId: "s2",
        createdAt: "2026-11-02T10:00:00.000Z",
      }),
      run({
        id: "earlier",
        engine: "chatgpt",
        sampleId: "s1",
        createdAt: "2026-11-01T10:00:00.000Z",
      }),
    ];
    expect(samplesOf(runs).map((sample) => sample.sampleId)).toEqual([
      "s1",
      "s2",
    ]);
  });
});
