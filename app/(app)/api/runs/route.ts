import { connection } from "next/server";
import { estimatedChargePerEngineCallUsd } from "@/features/shared/schedule/schedule";
import { readBrand } from "@/lib/brand/brand";
import {
  assertSpendableAtLeast,
  isInsufficientCreditsError,
} from "@/lib/credits/credit-spendable";
import { debitCredits } from "@/lib/credits/credits";
import { rejectIfDemoWorkspace } from "@/lib/demo/demo";
import { readPrompts } from "@/lib/prompts/prompts";
import { isRetryableRateLimitError } from "@/lib/rate-limit";
import { executeEngineRun, publicRunError } from "@/lib/runs/execute-run";
import { replaceFailedRun } from "@/lib/runs/replace-failed-run";
import { type Engine, isEngine } from "@/lib/runs/run-fields";
import { appendRun } from "@/lib/runs/runs";
import { withWorkspace } from "@/lib/workspace/workspace";

export const maxDuration = 180;

export async function POST(request: Request) {
  await connection();

  const demoBlocked = await rejectIfDemoWorkspace();
  if (demoBlocked) return demoBlocked;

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

  try {
    await withWorkspace(async ({ workspace }) => {
      await assertSpendableAtLeast(
        workspace,
        estimatedChargePerEngineCallUsd(),
      );
    });

    const brand = await readBrand();
    let credits = null;
    const run = await executeEngineRun({
      prompt,
      engine: job.engine,
      sampleId: job.sampleId,
      brand,
      persist: async (next) => {
        if (job.replaceRunId) {
          await replaceFailedRun(job.replaceRunId, next);
        } else {
          await appendRun(next);
        }
      },
      onCharge: async (amountUsd, run) => {
        credits = await debitCredits(amountUsd, {
          runId: run.id,
          sampleId: run.sampleId ?? job.sampleId,
          engine: run.engine,
        });
      },
    });
    return Response.json({
      ...run,
      credits,
      ...(job.replaceRunId ? { replacedRunId: job.replaceRunId } : {}),
    });
  } catch (error) {
    if (isInsufficientCreditsError(error)) {
      return Response.json(
        { error: publicRunError(error), code: "payment_required" },
        { status: 402 },
      );
    }
    const status = isRetryableRateLimitError(error) ? 429 : 500;
    return Response.json({ error: publicRunError(error) }, { status });
  }
}

function readJob(payload: unknown): {
  promptId: string;
  engine: Engine;
  sampleId: string;
  replaceRunId: string | null;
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
  let replaceRunId: string | null = null;
  if (record.replaceRunId !== undefined && record.replaceRunId !== null) {
    if (
      typeof record.replaceRunId !== "string" ||
      record.replaceRunId.length === 0 ||
      record.replaceRunId.length > 80
    ) {
      return null;
    }
    replaceRunId = record.replaceRunId;
  }
  return {
    promptId: record.promptId,
    engine: record.engine,
    sampleId: record.sampleId,
    replaceRunId,
  };
}
