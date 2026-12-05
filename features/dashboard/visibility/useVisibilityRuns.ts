"use client";

import { useState } from "react";
import {
  remainingJobsForSample,
  sampleAttemptsComplete,
} from "@/features/dashboard/visibility/sample/run-sample";
import {
  canAffordSample,
  estimateSampleChargeUsd,
} from "@/features/shared/schedule/schedule";
import { formatCredit } from "@/lib/cost";
import type { Credits } from "@/lib/credits/credit-fields";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  ENGINES,
  type Engine,
  engineLabel,
  isRun,
  type Run,
} from "@/lib/runs/run-fields";
import type { SamplePoint } from "@/lib/visibility/visibility";

export function useVisibilityRuns(input: {
  activePrompts: Prompt[];
  initialRuns: Run[];
  setupBlocked: boolean;
  credits: Credits;
  setCredits: (credits: Credits) => void;
}) {
  const [runs, setRuns] = useState(input.initialRuns);
  const [runsFromServer, setRunsFromServer] = useState(input.initialRuns);
  if (input.initialRuns !== runsFromServer) {
    setRunsFromServer(input.initialRuns);
    setRuns(input.initialRuns);
  }

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [fetchPromptText, setFetchPromptText] = useState("");
  const [fetchEngines, setFetchEngines] = useState<
    Partial<Record<Engine, "pending" | "ok" | "failed">>
  >({});
  const [runStartedAt, setRunStartedAt] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [chosenSampleId, setChosenSampleId] = useState<string | null>(null);

  function beginPromptFetch(
    label: string,
    promptText: string,
    engines: Engine[],
  ) {
    setProgress(label);
    setFetchPromptText(promptText);
    setFetchEngines(
      Object.fromEntries(
        engines.map((engine) => [engine, "pending"]),
      ) as Partial<Record<Engine, "pending" | "ok" | "failed">>,
    );
  }

  function clearPromptFetch() {
    setProgress("");
    setFetchPromptText("");
    setFetchEngines({});
  }

  function markEngineFetch(engine: Engine, status: "ok" | "failed") {
    setFetchEngines((current) => ({ ...current, [engine]: status }));
  }

  async function askPrompt(
    promptId: string,
    engine: Engine,
    sampleId: string,
  ): Promise<Run | null> {
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId, engine, sampleId }),
      });
      const payload: unknown = await response.json();
      const nextCredits = readCreditsPayload(payload);
      if (nextCredits) input.setCredits(nextCredits);
      if (isRun(payload)) {
        setRuns((current) => [...current, payload]);
        markEngineFetch(engine, payload.status === "failed" ? "failed" : "ok");
        return payload;
      }
      setNote(readError(payload));
      markEngineFetch(engine, "failed");
      return null;
    } catch {
      setNote(`${engineLabel(engine)} could not be reached.`);
      markEngineFetch(engine, "failed");
      return null;
    }
  }

  async function runSample() {
    if (running || input.setupBlocked) return;
    const active = input.activePrompts;
    if (!canAffordSample(input.credits.balanceUsd, active.length)) {
      const needed = estimateSampleChargeUsd(active.length);
      setNote(
        `Not enough credit for a full sample (need ≈${formatCredit(needed)}, have ${formatCredit(input.credits.balanceUsd)}). Top up or deactivate some prompts.`,
      );
      return;
    }
    const sampleId = crypto.randomUUID();
    setChosenSampleId(sampleId);
    setRunStartedAt(new Date().toISOString());
    setRunning(true);
    setNote("");
    for (let index = 0; index < active.length; index += 1) {
      const prompt = active[index]!;
      beginPromptFetch(`Asking ${index + 1} of ${active.length}`, prompt.text, [
        ...ENGINES,
      ]);
      await Promise.all(
        ENGINES.map((engine) => askPrompt(prompt.id, engine, sampleId)),
      );
    }
    clearPromptFetch();
    setRunStartedAt(null);
    setRunning(false);
  }

  async function runRemaining(activeSample: SamplePoint) {
    const remainingJobs = remainingJobsForSample(
      input.activePrompts,
      runs,
      activeSample.sampleId,
    );
    if (running || remainingJobs.length === 0) return;
    const sampleId = activeSample.sampleId;
    setChosenSampleId(sampleId);
    setRunStartedAt(activeSample.startedAt);
    setRunning(true);
    setNote("");
    for (let index = 0; index < remainingJobs.length; index += 1) {
      const job = remainingJobs[index]!;
      beginPromptFetch(
        `Remaining ${index + 1} of ${remainingJobs.length}`,
        job.prompt.text,
        job.engines,
      );
      await Promise.all(
        job.engines.map((engine) => askPrompt(job.prompt.id, engine, sampleId)),
      );
    }
    clearPromptFetch();
    setRunStartedAt(null);
    setRunning(false);
  }

  async function retryFailedRun(failed: Run): Promise<void> {
    if (failed.status !== "failed" || !failed.sampleId) {
      throw new Error("That run cannot be retried.");
    }
    const response = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        promptId: failed.promptId,
        engine: failed.engine,
        sampleId: failed.sampleId,
        replaceRunId: failed.id,
      }),
    });
    const payload: unknown = await response.json();
    const nextCredits = readCreditsPayload(payload);
    if (nextCredits) input.setCredits(nextCredits);
    if (!response.ok || !isRun(payload)) {
      throw new Error(readError(payload));
    }
    setRuns((current) => [
      ...current.filter((run) => run.id !== failed.id),
      payload,
    ]);
  }

  function remainingForSample(sampleId: string) {
    return remainingJobsForSample(input.activePrompts, runs, sampleId);
  }

  function isSampleComplete(sampleId: string) {
    return sampleAttemptsComplete(input.activePrompts, runs, sampleId);
  }

  return {
    runs,
    setRuns,
    running,
    progress,
    fetchPromptText,
    fetchEngines,
    runStartedAt,
    note,
    setNote,
    chosenSampleId,
    setChosenSampleId,
    runSample,
    runRemaining,
    retryFailedRun,
    remainingForSample,
    isSampleComplete,
  };
}

function readCreditsPayload(payload: unknown): Credits | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("credits" in payload)) return null;
  const credits = payload.credits;
  if (typeof credits !== "object" || credits === null) return null;
  const record = credits as Record<string, unknown>;
  if (
    typeof record.balanceUsd !== "number" ||
    !Number.isFinite(record.balanceUsd) ||
    typeof record.startingBalanceUsd !== "number" ||
    !Number.isFinite(record.startingBalanceUsd)
  ) {
    return null;
  }
  return {
    balanceUsd: record.balanceUsd,
    startingBalanceUsd: record.startingBalanceUsd,
  };
}

function readError(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error
  ) {
    return payload.error;
  }
  return "The request failed.";
}
