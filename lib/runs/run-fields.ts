import type { Language } from "@/lib/prompts/prompt-fields";

export const ENGINES = ["chatgpt", "perplexity", "gemini"] as const;

export type Engine = (typeof ENGINES)[number];

export type Citation = {
  url: string;
  title: string;
};

export type CostSource = "billed" | "estimated";

export type PotentialCompetitorsCache = {
  names: string[];
  knownKey: string;
};

export type Run = {
  id: string;
  promptId: string;
  promptText: string;
  country: string;
  language: Language;
  engine: Engine;
  status: "ok" | "failed";
  answer: string;
  citations: Citation[];
  mentioned: boolean;
  searched: boolean;
  model: string;
  createdAt: string;
  error: string;
  costUsd: number | null;
  costSource: CostSource | null;
  feeUsd: number | null;
  sampleId: string | null;
  potentialCompetitors: PotentialCompetitorsCache | null;
};

export function isEngine(value: string): value is Engine {
  return (ENGINES as readonly string[]).includes(value);
}

export function engineLabel(engine: Engine): string {
  if (engine === "chatgpt") return "ChatGPT";
  if (engine === "perplexity") return "Perplexity";
  return "Gemini";
}

export function isRun(value: unknown): value is Run {
  if (typeof value !== "object" || value === null) return false;
  const run = value as Partial<Run>;
  return (
    typeof run.id === "string" &&
    typeof run.promptText === "string" &&
    typeof run.engine === "string" &&
    isEngine(run.engine) &&
    (run.status === "ok" || run.status === "failed") &&
    typeof run.answer === "string" &&
    typeof run.mentioned === "boolean" &&
    typeof run.searched === "boolean" &&
    typeof run.createdAt === "string" &&
    typeof run.error === "string" &&
    (typeof run.costUsd === "number" || run.costUsd === null) &&
    (run.costSource === "billed" ||
      run.costSource === "estimated" ||
      run.costSource === null) &&
    (typeof run.feeUsd === "number" || run.feeUsd === null) &&
    typeof run.sampleId === "string" &&
    run.sampleId.length > 0 &&
    (run.potentialCompetitors === null ||
      (typeof run.potentialCompetitors === "object" &&
        run.potentialCompetitors !== null &&
        typeof run.potentialCompetitors.knownKey === "string" &&
        Array.isArray(run.potentialCompetitors.names) &&
        run.potentialCompetitors.names.every(
          (name) => typeof name === "string",
        )))
  );
}
