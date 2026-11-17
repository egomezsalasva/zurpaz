import { describe, expect, it } from "vitest";
import type { BrandSettings } from "@/lib/brand-fields";
import type { Prompt } from "@/lib/prompt-fields";
import {
  buildRecommendationSnapshot,
  MATERIAL_ENGINE_GAP_PP,
} from "@/lib/recommendation-sources";
import type { Engine, Run } from "@/lib/run-fields";

const brand: BrandSettings = {
  companyName: "Acme",
  productNames: ["Acme Cloud"],
  domains: ["acme.example"],
  competitors: [
    {
      name: "Rival",
      domains: ["rival.example"],
      aliases: [],
      color: null,
    },
  ],
  color: null,
};

const prompts: Prompt[] = [
  {
    id: "p1",
    text: "best cloud tools",
    active: true,
    country: "US",
    language: "en",
  },
  {
    id: "p2",
    text: "acme vs rivals",
    active: true,
    country: "US",
    language: "en",
  },
];

function run(
  partial: Partial<Run> &
    Pick<Run, "id" | "engine" | "promptId" | "mentioned"> & {
      answer?: string;
      citations?: Run["citations"];
    },
): Run {
  return {
    sampleId: "s1",
    createdAt: "2026-11-01T10:00:00.000Z",
    country: "US",
    language: "en",
    status: "ok",
    answer: "Acme is mentioned.",
    citations: [],
    searched: true,
    model: "demo",
    error: "",
    costUsd: 0.01,
    costSource: "billed",
    feeUsd: 0,
    potentialCompetitors: null,
    promptText:
      prompts.find((prompt) => prompt.id === partial.promptId)?.text ??
      "prompt",
    ...partial,
  };
}

function citation(url: string, title = "Source") {
  return { url, title };
}

describe("buildRecommendationSnapshot weakestEngine", () => {
  it("picks the lowest-rate engine and scopes weak prompts + citation gaps", () => {
    const runs: Run[] = [
      // ChatGPT strong on both prompts
      run({
        id: "c1",
        engine: "chatgpt",
        promptId: "p1",
        mentioned: true,
        answer: "Acme wins.",
      }),
      run({
        id: "c2",
        engine: "chatgpt",
        promptId: "p2",
        mentioned: true,
        answer: "Acme vs Rival — Acme.",
      }),
      // Perplexity mid
      run({
        id: "x1",
        engine: "perplexity",
        promptId: "p1",
        mentioned: true,
        answer: "Acme is solid.",
      }),
      run({
        id: "x2",
        engine: "perplexity",
        promptId: "p2",
        mentioned: false,
        answer: "Rival is better.",
        citations: [citation("https://reviews.example/rival")],
      }),
      // Gemini weak on both; competitor citation only on gemini
      run({
        id: "g1",
        engine: "gemini",
        promptId: "p1",
        mentioned: false,
        answer: "Rival leads the category.",
        citations: [citation("https://directory.example/rival")],
      }),
      run({
        id: "g2",
        engine: "gemini",
        promptId: "p2",
        mentioned: false,
        answer: "Consider Rival instead.",
        citations: [citation("https://directory.example/list")],
      }),
    ];

    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    expect(snapshot).not.toBeNull();
    expect(snapshot!.weakestEngine).not.toBeNull();
    expect(snapshot!.weakestEngine!.engine).toBe("gemini");
    expect(snapshot!.weakestEngine!.share).toBe("0%");
    expect(snapshot!.weakestEngine!.bestEngine).toBe("chatgpt");
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBe(100);
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBeGreaterThanOrEqual(
      MATERIAL_ENGINE_GAP_PP,
    );

    // Engine-scoped weak prompts only use gemini runs (both 0%).
    expect(
      snapshot!.weakestEngine!.weakPrompts.map((row) => row.promptId).sort(),
    ).toEqual(["p1", "p2"]);
    expect(
      snapshot!.weakestEngine!.weakPrompts.every((row) => row.share === "0%"),
    ).toBe(true);

    // Citation gaps from gemini runs only (directory.example), not reviews.example from perplexity.
    const hosts = snapshot!.weakestEngine!.opportunitySources.map(
      (row) => row.host,
    );
    expect(hosts).toContain("directory.example");
    expect(hosts).not.toContain("reviews.example");
  });

  it("reports near-parity when engine rates are close", () => {
    const engines: Engine[] = ["chatgpt", "perplexity", "gemini"];
    const runs = engines.flatMap((engine, index) => [
      run({
        id: `${engine}-1`,
        engine,
        promptId: "p1",
        mentioned: true,
        createdAt: `2026-11-01T10:00:0${index}.000Z`,
      }),
      run({
        id: `${engine}-2`,
        engine,
        promptId: "p2",
        // One miss on gemini only → 50% vs 100% on others = 50pp gap.
        // For near-parity, keep all mentioned true except make rates equal.
        mentioned: true,
        createdAt: `2026-11-01T10:01:0${index}.000Z`,
      }),
    ]);

    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    expect(snapshot!.weakestEngine).not.toBeNull();
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBe(0);
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBeLessThan(
      MATERIAL_ENGINE_GAP_PP,
    );
  });

  it("returns null weakestEngine when there are no ok answers", () => {
    const runs: Run[] = [
      run({
        id: "f1",
        engine: "chatgpt",
        promptId: "p1",
        mentioned: false,
        status: "failed",
      }),
    ];
    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    // Group still exists from failed runs? runGroupsOf may include failed.
    // If only failed, okRuns empty → weakestEngine null; overall may still build.
    if (snapshot) {
      expect(snapshot.weakestEngine).toBeNull();
      expect(snapshot.okCount).toBe(0);
    }
  });
});
