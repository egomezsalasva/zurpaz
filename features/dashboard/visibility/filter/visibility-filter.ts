import { dateLabel } from "@/features/shared/dates/date-format";
import type { Run } from "@/lib/run-fields";
import { samplesOf } from "@/lib/visibility";

export type VisibilityFilter =
  | { kind: "lastSamples"; count: number }
  | { kind: "lastDays"; days: number };

export const MAX_SAMPLE_FILTER = 30;
export const DEFAULT_SAMPLE_FILTER = 5;
export const MAX_DAY_FILTER = 90;
export const DEFAULT_DAY_FILTER = 5;

export const DATE_FILTER_PRESETS: {
  days: 7 | 14 | 30;
  label: string;
  hint: string;
}[] = [
  { days: 7, label: "Last week", hint: "Runs from the past 7 days" },
  { days: 14, label: "Last two weeks", hint: "Runs from the past 14 days" },
  { days: 30, label: "Last month", hint: "Runs from the past 30 days" },
];

export type FilterDateRange = {
  start: Date;
  end: Date;
};

export function daysFilterLabel(days: number): string {
  if (days === 1) return "Last 1 day";
  const preset = DATE_FILTER_PRESETS.find((item) => item.days === days);
  if (preset) return preset.label;
  return `Last ${days} days`;
}

export function filterLabel(
  filter: VisibilityFilter,
  now: Date = new Date(),
  sampleRange: FilterDateRange | null = null,
): string {
  if (filter.kind === "lastSamples") {
    const base =
      filter.count === 1 ? "Last 1 run" : `Last ${filter.count} runs`;
    if (!sampleRange) return base;
    return `${base} · ${dateLabel.format(sampleRange.start)} – ${dateLabel.format(sampleRange.end)}`;
  }
  const base = daysFilterLabel(filter.days);
  const start = new Date(now.getTime() - filter.days * 24 * 60 * 60 * 1000);
  return `${base} · ${dateLabel.format(start)} – ${dateLabel.format(now)}`;
}

/** Earliest → latest startedAt from the samples currently on the chart. */
export function sampleDateRangeOf(
  samples: { startedAt: string }[],
): FilterDateRange | null {
  if (samples.length === 0) return null;
  let start = Date.parse(samples[0]!.startedAt);
  let end = start;
  for (const sample of samples) {
    const at = Date.parse(sample.startedAt);
    if (!Number.isFinite(at)) continue;
    start = Math.min(start, at);
    end = Math.max(end, at);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return { start: new Date(start), end: new Date(end) };
}

export function clampSampleCount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SAMPLE_FILTER;
  return Math.min(MAX_SAMPLE_FILTER, Math.max(1, Math.round(value)));
}

export function clampDayCount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DAY_FILTER;
  return Math.min(MAX_DAY_FILTER, Math.max(1, Math.round(value)));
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
