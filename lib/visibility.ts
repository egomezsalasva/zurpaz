import type { Engine, Run } from "@/lib/run-fields";

export type EngineShare = {
  mentioned: number;
  total: number;
};

export type WeekPoint = {
  week: string;
  label: string;
  chatgpt: EngineShare;
  perplexity: EngineShare;
};

const weekLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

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
  return `${((share.mentioned / share.total) * 100).toFixed(1)}%`;
}

export function sharePercent(share: EngineShare): number | null {
  if (share.total === 0) return null;
  return (share.mentioned / share.total) * 100;
}

export function weeklyShares(runs: Run[]): WeekPoint[] {
  const byWeek = new Map<string, Run[]>();
  for (const run of runs) {
    if (run.status !== "ok") continue;
    const week = mondayOf(run.createdAt);
    const group = byWeek.get(week);
    if (group) group.push(run);
    else byWeek.set(week, [run]);
  }

  return [...byWeek.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([week, group]) => ({
      week,
      label: weekLabel.format(new Date(`${week}T00:00:00.000Z`)),
      chatgpt: shareOf(group, "chatgpt"),
      perplexity: shareOf(group, "perplexity"),
    }));
}

export function failedCount(runs: Run[]): number {
  return runs.filter((run) => run.status === "failed").length;
}

function mondayOf(iso: string): string {
  const parsed = new Date(iso);
  const day = new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
    ),
  );
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() - weekday + 1);
  return day.toISOString().slice(0, 10);
}
