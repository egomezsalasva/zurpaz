import { chargeUsd, roundUsd } from "@/lib/cost";
import type { Engine, Run } from "@/lib/runs/run-fields";

export type EngineShare = {
  mentioned: number;
  total: number;
};

export function shareOf(runs: Run[], engine?: Engine): EngineShare {
  const answered = runs.filter(
    (run) =>
      run.status === "ok" && (engine === undefined || run.engine === engine),
  );
  return {
    mentioned: answered.filter((run) => run.mentioned).length,
    total: answered.length,
  };
}

export function formatShare(share: EngineShare): string {
  if (share.total === 0) return "—";
  const percent = ((share.mentioned / share.total) * 100).toFixed(1);
  return `${percent.endsWith(".0") ? percent.slice(0, -2) : percent}%`;
}

export function failedCount(runs: Run[]): number {
  return runs.filter((run) => run.status === "failed").length;
}

export type EngineSample = {
  calls: number;
  mentioned: number;
  total: number;
  costUsd: number | null;
  costEstimated: boolean;
  model: string;
};

export type SamplePoint = {
  sampleId: string;
  startedAt: string;
  chatgpt: EngineSample;
  perplexity: EngineSample;
  gemini: EngineSample;
};

const SAMPLE_GAP_MS = 60_000;

export type RunGroup = {
  sampleId: string;
  startedAt: string;
  runs: Run[];
};

export function runGroupsOf(runs: Run[]): RunGroup[] {
  const stamped = new Map<string, Run[]>();
  const legacy: Run[] = [];
  for (const run of runs) {
    if (run.sampleId) {
      const group = stamped.get(run.sampleId) ?? [];
      group.push(run);
      stamped.set(run.sampleId, group);
    } else {
      legacy.push(run);
    }
  }

  return [...clusterLegacy(legacy), ...stamped.values()]
    .sort((left, right) => startedAt(left).localeCompare(startedAt(right)))
    .map((group) => ({
      sampleId: group[0]?.sampleId ?? `legacy-${startedAt(group)}`,
      startedAt: startedAt(group),
      runs: group,
    }));
}

export function samplesOf(runs: Run[]): SamplePoint[] {
  return runGroupsOf(runs).map((group) => ({
    sampleId: group.sampleId,
    startedAt: group.startedAt,
    chatgpt: engineSample(group.runs, "chatgpt"),
    perplexity: engineSample(group.runs, "perplexity"),
    gemini: engineSample(group.runs, "gemini"),
  }));
}

function clusterLegacy(runs: Run[]): Run[][] {
  const sorted = [...runs].sort((left, right) =>
    left.createdAt.localeCompare(right.createdAt),
  );
  const groups: Run[][] = [];
  for (const run of sorted) {
    const current = groups[groups.length - 1];
    const previous = current?.[current.length - 1];
    const gap = previous
      ? Date.parse(run.createdAt) - Date.parse(previous.createdAt)
      : 0;
    if (!current || gap > SAMPLE_GAP_MS) groups.push([run]);
    else current.push(run);
  }
  return groups;
}

function engineSample(group: Run[], engine: Engine): EngineSample {
  const calls = group.filter((run) => run.engine === engine);
  const answered = calls.filter((run) => run.status === "ok");
  const recorded =
    answered.length === 0 || answered.every((run) => run.costUsd !== null);
  const models = [
    ...new Set(calls.map((run) => run.model).filter((model) => model !== "")),
  ];
  return {
    calls: calls.length,
    mentioned: answered.filter((run) => run.mentioned).length,
    total: answered.length,
    costUsd:
      answered.length > 0 && recorded
        ? roundUsd(
            answered.reduce((sum, run) => {
              if (run.costUsd === null) return sum;
              if (run.feeUsd !== null) {
                return sum + roundUsd(run.costUsd + run.feeUsd);
              }
              return sum + chargeUsd(run.costUsd);
            }, 0),
          )
        : null,
    costEstimated: answered.some((run) => run.costSource === "estimated"),
    model: models.join(", "),
  };
}

function startedAt(group: Run[]): string {
  return group.reduce(
    (earliest, run) => (run.createdAt < earliest ? run.createdAt : earliest),
    group[0]?.createdAt ?? "",
  );
}
