import { describe, expect, it } from "vitest";
import type { Run } from "@/lib/run-fields";
import {
  clampDayCount,
  clampSampleCount,
  DEFAULT_DAY_FILTER,
  DEFAULT_SAMPLE_FILTER,
  filterLabel,
  filterRuns,
  MAX_DAY_FILTER,
  MAX_SAMPLE_FILTER,
} from "@/features/dashboard/visibility/filter/visibility-filter";

function run(
  partial: Partial<Run> & Pick<Run, "id" | "sampleId" | "createdAt">,
): Run {
  return {
    promptId: "p1",
    promptText: "prompt",
    country: "US",
    language: "en",
    engine: "chatgpt",
    status: "ok",
    answer: "answer",
    citations: [],
    mentioned: true,
    searched: true,
    model: "gpt",
    error: "",
    costUsd: null,
    costSource: null,
    feeUsd: null,
    potentialCompetitors: null,
    ...partial,
  };
}

describe("filterLabel", () => {
  it("labels last-samples filters", () => {
    expect(filterLabel({ kind: "lastSamples", count: 1 })).toBe("Last 1 run");
    expect(filterLabel({ kind: "lastSamples", count: 5 })).toBe("Last 5 runs");
  });

  it("labels last-samples filters with the visible sample range", () => {
    const range = {
      start: new Date("2026-11-03T12:00:00.000Z"),
      end: new Date("2026-11-10T12:00:00.000Z"),
    };
    expect(
      filterLabel({ kind: "lastSamples", count: 5 }, new Date(), range),
    ).toBe("Last 5 runs · 3 Nov – 10 Nov");
  });

  it("labels last-days filters with the date range", () => {
    const now = new Date("2026-11-10T12:00:00.000Z");
    expect(filterLabel({ kind: "lastDays", days: 5 }, now)).toBe(
      "Last 5 days · 5 Nov – 10 Nov",
    );
    expect(filterLabel({ kind: "lastDays", days: 7 }, now)).toBe(
      "Last week · 3 Nov – 10 Nov",
    );
    expect(filterLabel({ kind: "lastDays", days: 14 }, now)).toBe(
      "Last two weeks · 27 Oct – 10 Nov",
    );
    expect(filterLabel({ kind: "lastDays", days: 30 }, now)).toBe(
      "Last month · 11 Oct – 10 Nov",
    );
  });

  it("uses the calendar window for last-days even when samples are passed", () => {
    const now = new Date("2026-11-10T12:00:00.000Z");
    const range = {
      start: new Date("2026-11-08T12:00:00.000Z"),
      end: new Date("2026-11-09T12:00:00.000Z"),
    };
    expect(filterLabel({ kind: "lastDays", days: 5 }, now, range)).toBe(
      "Last 5 days · 5 Nov – 10 Nov",
    );
  });
});

describe("clampSampleCount", () => {
  it("defaults non-finite values", () => {
    expect(clampSampleCount(Number.NaN)).toBe(DEFAULT_SAMPLE_FILTER);
  });

  it("clamps to 1..MAX", () => {
    expect(clampSampleCount(0)).toBe(1);
    expect(clampSampleCount(MAX_SAMPLE_FILTER + 10)).toBe(MAX_SAMPLE_FILTER);
    expect(clampSampleCount(7.4)).toBe(7);
  });
});

describe("clampDayCount", () => {
  it("defaults non-finite values", () => {
    expect(clampDayCount(Number.NaN)).toBe(DEFAULT_DAY_FILTER);
  });

  it("clamps to 1..MAX", () => {
    expect(clampDayCount(0)).toBe(1);
    expect(clampDayCount(MAX_DAY_FILTER + 10)).toBe(MAX_DAY_FILTER);
    expect(clampDayCount(12.6)).toBe(13);
  });
});

describe("filterRuns", () => {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const runs = [
    run({
      id: "1",
      sampleId: "s1",
      createdAt: new Date(now - 10 * day).toISOString(),
    }),
    run({
      id: "2",
      sampleId: "s2",
      createdAt: new Date(now - 3 * day).toISOString(),
    }),
    run({
      id: "3",
      sampleId: "s3",
      createdAt: new Date(now - 1 * day).toISOString(),
    }),
  ];

  it("keeps the last N samples", () => {
    const scoped = filterRuns(runs, { kind: "lastSamples", count: 2 });
    expect(scoped.map((item) => item.sampleId)).toEqual(["s2", "s3"]);
  });

  it("keeps runs inside a day window", () => {
    const scoped = filterRuns(runs, { kind: "lastDays", days: 5 });
    expect(scoped.map((item) => item.sampleId)).toEqual(["s2", "s3"]);
  });

  it("returns all samples when count exceeds available", () => {
    const scoped = filterRuns(runs, { kind: "lastSamples", count: 99 });
    expect(scoped.map((item) => item.sampleId)).toEqual(["s1", "s2", "s3"]);
  });

  it("returns an empty list for empty input", () => {
    expect(filterRuns([], { kind: "lastSamples", count: 5 })).toEqual([]);
    expect(filterRuns([], { kind: "lastDays", days: 7 })).toEqual([]);
  });
});
