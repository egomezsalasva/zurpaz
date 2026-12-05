import { describe, expect, it } from "vitest";
import { eventImpact } from "@/lib/recommendations/recommendation-event-impact";
import type { Engine, Run } from "@/lib/runs/run-fields";

function run(
  partial: Partial<Run> &
    Pick<Run, "id" | "engine" | "promptId" | "sampleId" | "mentioned"> & {
      createdAt?: string;
      status?: Run["status"];
    },
): Run {
  return {
    promptText: "prompt",
    country: "US",
    language: "en",
    status: "ok",
    answer: "Acme",
    citations: [],
    searched: true,
    model: "demo",
    error: "",
    costUsd: 0.01,
    costSource: "billed",
    feeUsd: 0,
    potentialCompetitors: null,
    createdAt: "2026-11-01T10:00:00.000Z",
    ...partial,
  };
}

function sampleRuns(
  sampleId: string,
  startedAt: string,
  promptId: string,
  mentionedByEngine: Partial<Record<Engine, boolean>>,
): Run[] {
  return (Object.keys(mentionedByEngine) as Engine[]).map((engine, index) =>
    run({
      id: `${sampleId}-${engine}`,
      sampleId,
      promptId,
      engine,
      mentioned: mentionedByEngine[engine] ?? false,
      createdAt: new Date(Date.parse(startedAt) + index * 1000).toISOString(),
    }),
  );
}

describe("eventImpact", () => {
  it("averages visibility in the 7 samples before and after the event", () => {
    const runs: Run[] = [
      ...sampleRuns("s1", "2026-11-01T10:00:00.000Z", "p1", {
        chatgpt: true,
        perplexity: false,
      }),
      ...sampleRuns("s2", "2026-11-02T10:00:00.000Z", "p1", {
        chatgpt: true,
        perplexity: true,
      }),
      ...sampleRuns("s3", "2026-11-10T10:00:00.000Z", "p1", {
        chatgpt: true,
        perplexity: true,
        gemini: true,
      }),
      ...sampleRuns("s4", "2026-11-11T10:00:00.000Z", "p1", {
        chatgpt: false,
        perplexity: true,
      }),
    ];

    const impact = eventImpact(runs, {
      occurredAt: "2026-11-05T12:00:00.000Z",
      promptIds: ["p1"],
    });

    // Before: s1 (1/2) + s2 (2/2) = 3/4 → 75%
    expect(impact.before).toEqual({
      mentioned: 3,
      total: 4,
      share: "75%",
      sampleCount: 2,
    });
    // After: s3 (3/3) + s4 (1/2) = 4/5 → 80%
    expect(impact.after).toEqual({
      mentioned: 4,
      total: 5,
      share: "80%",
      sampleCount: 2,
    });
    expect(impact.deltaPp).toBe(5);
  });

  it("scopes to linked prompts only", () => {
    const runs: Run[] = [
      ...sampleRuns("s1", "2026-11-01T10:00:00.000Z", "p1", {
        chatgpt: true,
      }),
      ...sampleRuns("s1b", "2026-11-01T10:00:00.000Z", "p2", {
        chatgpt: false,
      }),
      ...sampleRuns("s2", "2026-11-10T10:00:00.000Z", "p1", {
        chatgpt: true,
      }),
      ...sampleRuns("s2b", "2026-11-10T10:00:00.000Z", "p2", {
        chatgpt: false,
      }),
    ];

    const impact = eventImpact(runs, {
      occurredAt: "2026-11-05T12:00:00.000Z",
      promptIds: ["p1"],
    });

    expect(impact.before.total).toBe(1);
    expect(impact.before.mentioned).toBe(1);
    expect(impact.after.total).toBe(1);
    expect(impact.after.mentioned).toBe(1);
    expect(impact.deltaPp).toBe(0);
  });

  it("returns null delta when a side has no answers", () => {
    const runs = sampleRuns("s1", "2026-11-10T10:00:00.000Z", "p1", {
      chatgpt: true,
    });
    const impact = eventImpact(runs, {
      occurredAt: "2026-11-05T12:00:00.000Z",
      promptIds: [],
    });
    expect(impact.before.total).toBe(0);
    expect(impact.after.total).toBe(1);
    expect(impact.deltaPp).toBeNull();
  });
});
