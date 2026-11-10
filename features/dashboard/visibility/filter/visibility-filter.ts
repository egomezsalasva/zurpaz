import { dateLabel } from "@/features/shared/dates/date-format";
import type { Run } from "@/lib/run-fields";
import { samplesOf } from "@/lib/visibility";

export type VisibilityFilter =
  | { kind: "lastSamples"; count: number }
  | { kind: "lastDays"; days: 5 | 7 | 30 };

export const MAX_SAMPLE_FILTER = 30;
export const DEFAULT_SAMPLE_FILTER = 5;

export const DATE_FILTER_OPTIONS: {
  days: 5 | 7 | 30;
  label: string;
  hint: string;
}[] = [
  { days: 5, label: "Last 5 days", hint: "Runs from the past 5 days" },
  { days: 7, label: "Last week", hint: "Runs from the past 7 days" },
  { days: 30, label: "Last month", hint: "Runs from the past 30 days" },
];

export function filterLabel(
  filter: VisibilityFilter,
  now: Date = new Date(),
): string {
  if (filter.kind === "lastSamples") {
    return filter.count === 1 ? "Last 1 run" : `Last ${filter.count} runs`;
  }
  const option = DATE_FILTER_OPTIONS.find((item) => item.days === filter.days);
  const label = option?.label ?? `Last ${filter.days} days`;
  const start = new Date(now.getTime() - filter.days * 24 * 60 * 60 * 1000);
  return `${label} · ${dateLabel.format(start)} – ${dateLabel.format(now)}`;
}

export function clampSampleCount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SAMPLE_FILTER;
  return Math.min(MAX_SAMPLE_FILTER, Math.max(1, Math.round(value)));
}

export function filterRuns(runs: Run[], filter: VisibilityFilter): Run[] {
  if (filter.kind === "lastSamples") {
    const sampleIds = samplesOf(runs)
      .slice(-filter.count)
      .map((sample) => sample.sampleId);
    const allowed = new Set(sampleIds);
    return runs.filter(
      (run) => run.sampleId !== null && allowed.has(run.sampleId),
    );
  }
  const cutoff = Date.now() - filter.days * 24 * 60 * 60 * 1000;
  return runs.filter((run) => Date.parse(run.createdAt) >= cutoff);
}
