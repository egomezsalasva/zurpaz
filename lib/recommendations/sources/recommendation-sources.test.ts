import { describe, expect, it } from "vitest";
import type { BrandSettings } from "@/lib/brand/brand-fields";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  buildRecommendationSnapshot,
  isMaterialCompetitorGap,
  isMaterialVisibilityGap,
  MATERIAL_ENGINE_GAP_PP,
} from "@/lib/recommendations/sources/recommendation-sources";
import type { Engine, Run } from "@/lib/runs/run-fields";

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
  it("prefers competitor-weak Gemini over visibility-weak Perplexity", () => {
    const runs: Run[] = [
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
        answer: "Acme over Rival.",
      }),
      // Perplexity: 0% brand visibility, Rival never mentioned → competitor gap 0
      run({
        id: "x1",
        engine: "perplexity",
        promptId: "p1",
        mentioned: false,
        answer: "Generic advice only.",
      }),
      run({
        id: "x2",
        engine: "perplexity",
        promptId: "p2",
        mentioned: false,
        answer: "Still generic.",
        citations: [citation("https://reviews.example/list")],
      }),
      // Gemini: brand on 1/2 (50% > perplexity 0%), Rival on 2/2 (100%) → gap -50
      run({
        id: "g1",
        engine: "gemini",
        promptId: "p1",
        mentioned: true,
        answer: "Acme is decent; Rival is stronger.",
        citations: [citation("https://brand-present.example/rival")],
      }),
      run({
        id: "g2",
        engine: "gemini",
        promptId: "p2",
        mentioned: false,
        answer: "Rival is the clear pick.",
        citations: [citation("https://directory.example/list")],
      }),
    ];

    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    expect(snapshot!.weakestEngine).not.toBeNull();
    expect(snapshot!.weakestEngine!.engine).toBe("gemini");
    expect(snapshot!.weakestEngine!.bestCompetitor).toBe("Rival");
    expect(snapshot!.weakestEngine!.competitorGapPp).toBe(-50);
    expect(isMaterialCompetitorGap(snapshot!.weakestEngine!)).toBe(true);
    // Visibility secondary: gemini 50% vs chatgpt 100% → 50pp behind
    expect(snapshot!.weakestEngine!.share).toBe("50%");
    expect(snapshot!.weakestEngine!.bestEngine).toBe("chatgpt");
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBe(50);

    // Citation gap hosts come only from this engine's runs where brand is absent.
    const hosts = snapshot!.weakestEngine!.opportunitySources.map(
      (row) => row.host,
    );
    expect(hosts).toEqual(["directory.example"]);
  });

  it("drops competitor-owned citation hosts from opportunity sources", () => {
    const runs: Run[] = [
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
        answer: "Acme over Rival.",
      }),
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
        mentioned: true,
        answer: "Acme recommended.",
      }),
      run({
        id: "g1",
        engine: "gemini",
        promptId: "p1",
        mentioned: false,
        answer: "Rival is the clear pick.",
        citations: [
          citation("https://rival.example/pricing"),
          citation("https://www.rival.com/"),
          citation("https://directory.example/list"),
        ],
      }),
      run({
        id: "g2",
        engine: "gemini",
        promptId: "p2",
        mentioned: false,
        answer: "Still Rival.",
      }),
    ];

    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    expect(snapshot?.opportunitySources.map((row) => row.host)).toEqual([
      "directory.example",
    ]);
    expect(
      snapshot?.weakestEngine?.opportunitySources.map((row) => row.host),
    ).toEqual(["directory.example"]);
  });

  it("falls back to visibility when competitor gaps are near-parity", () => {
    // All engines: brand mentioned, Rival never → competitorGap 0 everywhere
    // Gemini visibility 0%, others 100% → weakest = gemini by visibility
    const runs: Run[] = [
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
        answer: "Acme again.",
      }),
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
        mentioned: true,
        answer: "Acme recommended.",
      }),
      run({
        id: "g1",
        engine: "gemini",
        promptId: "p1",
        mentioned: false,
        answer: "No vendor named.",
        citations: [citation("https://directory.example/list")],
      }),
      run({
        id: "g2",
        engine: "gemini",
        promptId: "p2",
        mentioned: false,
        answer: "Still no vendor.",
        citations: [citation("https://directory.example/other")],
      }),
    ];

    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    expect(snapshot!.weakestEngine!.engine).toBe("gemini");
    expect(snapshot!.weakestEngine!.competitorGapPp).toBe(0);
    expect(isMaterialCompetitorGap(snapshot!.weakestEngine!)).toBe(false);
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBe(100);
    expect(isMaterialVisibilityGap(snapshot!.weakestEngine!)).toBe(true);
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBeGreaterThanOrEqual(
      MATERIAL_ENGINE_GAP_PP,
    );
  });

  it("reports near-parity when competitor and visibility gaps are small", () => {
    const engines: Engine[] = ["chatgpt", "perplexity", "gemini"];
    const runs = engines.flatMap((engine, index) => [
      run({
        id: `${engine}-1`,
        engine,
        promptId: "p1",
        mentioned: true,
        answer: "Acme is great.",
        createdAt: `2026-11-01T10:00:0${index}.000Z`,
      }),
      run({
        id: `${engine}-2`,
        engine,
        promptId: "p2",
        mentioned: true,
        answer: "Acme over others.",
        createdAt: `2026-11-01T10:01:0${index}.000Z`,
      }),
    ]);

    const snapshot = buildRecommendationSnapshot({ runs, brand, prompts });
    expect(snapshot!.weakestEngine).not.toBeNull();
    expect(snapshot!.weakestEngine!.competitorGapPp).toBe(0);
    expect(snapshot!.weakestEngine!.gapVsBestPp).toBe(0);
    expect(isMaterialCompetitorGap(snapshot!.weakestEngine!)).toBe(false);
    expect(isMaterialVisibilityGap(snapshot!.weakestEngine!)).toBe(false);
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
    if (snapshot) {
      expect(snapshot.weakestEngine).toBeNull();
      expect(snapshot.okCount).toBe(0);
    }
  });
});
