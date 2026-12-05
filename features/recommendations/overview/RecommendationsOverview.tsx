import { MetricLabel } from "@/features/recommendations/overview/MetricLabel";
import reco from "@/features/recommendations/recommendations.module.css";
import { formatDate, formatTime } from "@/features/shared/dates/date-format";
import type { RecommendationSnapshot } from "@/lib/recommendations/sources/recommendation-sources";
import { ENGINES, engineLabel } from "@/lib/runs/run-fields";
import { formatShare } from "@/lib/visibility/visibility";

export function RecommendationsOverview({
  snapshot,
  boardUpdatedAt,
  lastDiscoveredAt,
}: {
  snapshot: RecommendationSnapshot;
  boardUpdatedAt: string | null | undefined;
  lastDiscoveredAt: string | null;
}) {
  return (
    <section className={reco.recoOverview}>
      <div className={reco.recoMetric}>
        <MetricLabel tip="Brand mention rate across all engines">
          Overall Visibility
        </MetricLabel>
        <strong>{formatShare(snapshot.overall)}</strong>
      </div>
      <div className={reco.recoMetricDivider} aria-hidden />
      {ENGINES.map((engine) => (
        <div key={engine} className={reco.recoMetric}>
          <MetricLabel tip={`Brand mention rate on ${engineLabel(engine)}`}>
            {engineLabel(engine)}
          </MetricLabel>
          <strong>{formatShare(snapshot.byEngine[engine])}</strong>
        </div>
      ))}
      <div className={reco.recoMetricDivider} aria-hidden />
      <div className={reco.recoMetric}>
        <MetricLabel tip="When the action plan was last generated">
          Action Plan
        </MetricLabel>
        {boardUpdatedAt ? (
          <strong className={reco.recoMetricDateTime}>
            <span suppressHydrationWarning>{formatDate(boardUpdatedAt)}</span>
            <span suppressHydrationWarning>{formatTime(boardUpdatedAt)}</span>
          </strong>
        ) : (
          <strong className={reco.recoMetricDateTime}>
            <span>—</span>
          </strong>
        )}
      </div>
      <div className={reco.recoMetric}>
        <MetricLabel tip="Last opportunity-source discovery">
          Sources
        </MetricLabel>
        {lastDiscoveredAt ? (
          <strong className={reco.recoMetricDateTime}>
            <span suppressHydrationWarning>{formatDate(lastDiscoveredAt)}</span>
            <span suppressHydrationWarning>{formatTime(lastDiscoveredAt)}</span>
          </strong>
        ) : (
          <strong className={reco.recoMetricDateTime}>
            <span>—</span>
          </strong>
        )}
      </div>
    </section>
  );
}
