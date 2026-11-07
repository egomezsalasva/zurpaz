import type { ReactNode } from "react";
import reco from "@/features/recommendations/recommendations.module.css";

export function MetricLabel({
  tip,
  children,
}: {
  tip: string;
  children: ReactNode;
}) {
  return (
    <span className={reco.recoMetricLabel}>
      {children}
      <span className={reco.recoMetricInfo}>
        <button
          type="button"
          className={reco.recoMetricInfoButton}
          aria-label={tip}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <circle
              cx="6"
              cy="6"
              r="5.25"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
            />
            <path
              d="M6 5.25v3.5M6 3.4h.01"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <span className={reco.recoMetricTip} role="tooltip">
          {tip}
        </span>
      </span>
    </span>
  );
}
