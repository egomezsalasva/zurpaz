import { randomUUID } from "node:crypto";
import { type BrandSettings, brandAliases } from "@/lib/brand/brand-fields";
import { chargeUsd, platformFeeUsd } from "@/lib/cost";
import { answerMentionsBrand } from "@/lib/mentions";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import { isRetryableRateLimitError } from "@/lib/rate-limit";
import { askEngine } from "@/lib/runs/ask";
import { type Engine, type Run } from "@/lib/runs/run-fields";

export async function executeEngineRun(input: {
  prompt: Prompt;
  engine: Engine;
  sampleId: string;
  brand: BrandSettings;
  persist: (run: Run) => Promise<void>;
  onCharge?: (amountUsd: number, run: Run) => Promise<void>;
}): Promise<Run> {
  const base = {
    id: randomUUID(),
    promptId: input.prompt.id,
    promptText: input.prompt.text,
    country: input.prompt.country,
    language: input.prompt.language,
    engine: input.engine,
    createdAt: new Date().toISOString(),
    sampleId: input.sampleId,
  };

  try {
    const answer = await askEngine(input.engine, input.prompt);
    const feeUsd =
      answer.costUsd === null ? null : platformFeeUsd(answer.costUsd);
    const run: Run = {
      ...base,
      status: "ok",
      answer: answer.answer,
      citations: answer.citations,
      mentioned: answerMentionsBrand(answer.answer, brandAliases(input.brand)),
      searched: answer.searched,
      model: answer.model,
      error: "",
      costUsd: answer.costUsd,
      costSource: answer.costSource,
      feeUsd,
      potentialCompetitors: null,
    };
    await input.persist(run);
    if (run.costUsd !== null && input.onCharge) {
      await input.onCharge(chargeUsd(run.costUsd), run);
    }
    return run;
  } catch (error) {
    // Transient 429s: let callers retry without a failed tombstone.
    // Quota/billing: persist failed and continue (do not block siblings).
    if (isRetryableRateLimitError(error)) throw error;

    const run: Run = {
      ...base,
      status: "failed",
      answer: "",
      citations: [],
      mentioned: false,
      searched: false,
      model: "",
      error: publicRunError(error),
      costUsd: null,
      costSource: null,
      feeUsd: null,
      potentialCompetitors: null,
    };
    await input.persist(run);
    return run;
  }
}

export function publicRunError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "The request failed.";
  return message
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\bsk-[A-Za-z0-9_-]+\b/g, "[redacted]")
    .replace(/\bpplx-[A-Za-z0-9_-]+\b/g, "[redacted]")
    .slice(0, 400);
}
