import type {
  EventImpact,
  EventImpactWindow,
  RecommendationEvent,
} from "@/lib/recommendations/recommendation-event-fields";
import type { Run } from "@/lib/runs/run-fields";
import { formatShare, runGroupsOf, shareOf } from "@/lib/visibility/visibility";

export function eventImpact(
  runs: Run[],
  event: Pick<RecommendationEvent, "occurredAt" | "promptIds">,
): EventImpact {
  const scoped =
    event.promptIds.length === 0
      ? runs
      : runs.filter((run) => event.promptIds.includes(run.promptId));
  const okRuns = scoped.filter((run) => run.status === "ok");
  const groups = runGroupsOf(okRuns);
  const beforeGroups = groups.filter(
    (group) => group.startedAt < event.occurredAt,
  );
  const afterGroups = groups.filter(
    (group) => group.startedAt >= event.occurredAt,
  );

  const beforeRuns = beforeGroups.flatMap((group) => group.runs);
  const afterRuns = afterGroups.flatMap((group) => group.runs);
  const before = windowOf(beforeRuns, beforeGroups.length);
  const after = windowOf(afterRuns, afterGroups.length);

  return {
    before,
    after,
    deltaPp: deltaPp(before, after),
  };
}

function windowOf(runs: Run[], sampleCount: number): EventImpactWindow {
  const share = shareOf(runs);
  return {
    mentioned: share.mentioned,
    total: share.total,
    share: formatShare(share),
    sampleCount,
  };
}

function deltaPp(
  before: EventImpactWindow,
  after: EventImpactWindow,
): number | null {
  if (before.total === 0 || after.total === 0) return null;
  const beforeRate = (before.mentioned / before.total) * 100;
  const afterRate = (after.mentioned / after.total) * 100;
  return Math.round((afterRate - beforeRate) * 10) / 10;
}
