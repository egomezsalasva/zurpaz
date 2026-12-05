import type { Prompt } from "@/lib/prompts/prompt-fields";
import { ENGINES, type Engine, type Run } from "@/lib/runs/run-fields";

export function remainingJobsForSample(
  activePrompts: Prompt[],
  runs: Run[],
  sampleId: string,
): { prompt: Prompt; engines: Engine[] }[] {
  const ok = new Set(
    runs
      .filter(
        (run) =>
          run.sampleId === sampleId &&
          run.status === "ok" &&
          activePrompts.some((prompt) => prompt.id === run.promptId),
      )
      .map((run) => `${run.promptId}:${run.engine}`),
  );
  const jobs: { prompt: Prompt; engines: Engine[] }[] = [];
  for (const prompt of activePrompts) {
    const engines = ENGINES.filter(
      (engine) => !ok.has(`${prompt.id}:${engine}`),
    );
    if (engines.length > 0) jobs.push({ prompt, engines: [...engines] });
  }
  return jobs;
}

export function sampleAttemptsComplete(
  activePrompts: Prompt[],
  runs: Run[],
  sampleId: string,
): boolean {
  if (activePrompts.length === 0) return false;
  const attempted = new Set(
    runs
      .filter((run) => run.sampleId === sampleId)
      .map((run) => `${run.promptId}:${run.engine}`),
  );
  return activePrompts.every((prompt) =>
    ENGINES.every((engine) => attempted.has(`${prompt.id}:${engine}`)),
  );
}
