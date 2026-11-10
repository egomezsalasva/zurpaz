import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { askEngine } from "@/lib/ask";
import { readBrand } from "@/lib/brand";
import { brandAliases } from "@/lib/brand-fields";
import { chargeUsd, platformFeeUsd } from "@/lib/cost";
import { debitCredits } from "@/lib/credits";
import { answerMentionsBrand } from "@/lib/mentions";
import { readPrompts } from "@/lib/prompts";
import { type Engine, isEngine, type Run } from "@/lib/run-fields";
import { appendRun } from "@/lib/runs";

export const maxDuration = 180;

export async function POST(request: Request) {
  await connection();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const job = readJob(payload);
  if (!job) {
    return Response.json(
      { error: "Choose a prompt and an engine." },
      { status: 400 },
    );
  }

  const prompts = await readPrompts();
  const prompt = prompts.find((item) => item.id === job.promptId);
  if (!prompt) {
    return Response.json(
      { error: "That prompt is no longer in the list." },
      { status: 400 },
    );
  }
  if (!prompt.active) {
    return Response.json(
      { error: "That prompt is turned off." },
      { status: 400 },
    );
  }

  const base = {
    id: randomUUID(),
    promptId: prompt.id,
    promptText: prompt.text,
    country: prompt.country,
    language: prompt.language,
    engine: job.engine,
    createdAt: new Date().toISOString(),
    sampleId: job.sampleId,
  };

  try {
    const answer = await askEngine(job.engine, prompt);
    const brand = await readBrand();
    const feeUsd =
      answer.costUsd === null ? null : platformFeeUsd(answer.costUsd);
    const run: Run = {
      ...base,
      status: "ok",
      answer: answer.answer,
      citations: answer.citations,
      mentioned: answerMentionsBrand(answer.answer, brandAliases(brand)),
      searched: answer.searched,
      model: answer.model,
      error: "",
      costUsd: answer.costUsd,
      costSource: answer.costSource,
      feeUsd,
      potentialCompetitors: null,
    };
    await appendRun(run);
    let credits = null;
    if (run.costUsd !== null) {
      credits = await debitCredits(chargeUsd(run.costUsd));
    }
    return Response.json({ ...run, credits });
  } catch (error) {
    const run: Run = {
      ...base,
      status: "failed",
      answer: "",
      citations: [],
      mentioned: false,
      searched: false,
      model: "",
      error: publicMessage(error),
      costUsd: null,
      costSource: null,
      feeUsd: null,
      potentialCompetitors: null,
    };
    try {
      await appendRun(run);
    } catch (writeError) {
      return Response.json(
        { error: publicMessage(writeError) },
        { status: 500 },
      );
    }
    return Response.json(run);
  }
}

function readJob(payload: unknown): {
  promptId: string;
  engine: Engine;
  sampleId: string;
} | null {
  if (typeof payload !== "object" || payload === null) return null;
  const record = payload as Record<string, unknown>;
  if (typeof record.promptId !== "string" || record.promptId.length === 0) {
    return null;
  }
  if (typeof record.engine !== "string" || !isEngine(record.engine))
    return null;
  if (typeof record.sampleId !== "string" || record.sampleId.length === 0) {
    return null;
  }
  if (record.sampleId.length > 80) return null;
  return {
    promptId: record.promptId,
    engine: record.engine,
    sampleId: record.sampleId,
  };
}

function publicMessage(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "The request failed.";
  return message
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\bsk-[A-Za-z0-9_-]+\b/g, "[redacted]")
    .replace(/\bpplx-[A-Za-z0-9_-]+\b/g, "[redacted]")
    .slice(0, 400);
}
