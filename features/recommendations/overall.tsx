"use client";

import { useState } from "react";
import type { OverallRecommendationPlan } from "@/lib/overall-recommendations";
import type { RecommendationSnapshot } from "@/lib/recommendation-sources";
import { ENGINES, engineLabel } from "@/lib/run-fields";
import { formatShare } from "@/lib/visibility";
import styles from "@/app/page.module.css";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function RecommendationsOverall({
  snapshot,
  initialPlan,
}: {
  snapshot: RecommendationSnapshot | null;
  initialPlan: OverallRecommendationPlan | null;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    if (!snapshot || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/recommendations/overall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId: snapshot.sampleId }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload));
        return;
      }
      if (!isPlan(payload)) {
        setError("Unexpected response from the recommendations API.");
        return;
      }
      setPlan(payload);
    } catch {
      setError("Could not reach the recommendations API.");
    } finally {
      setBusy(false);
    }
  }

  const sources = snapshot?.opportunitySources.slice(0, 12) ?? [];

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Overall reviews every prompt and your current brand visibility, then
        builds a plan to improve it with proven AEO methods. You’ll get
        actionable tasks, plus a scan of sites and sources where competitors
        already appear so we can suggest places your brand could show up too.
      </p>

      {!snapshot ? (
        <p className={styles.summary}>
          Run visibility first to unlock overall recommendations.
        </p>
      ) : (
        <>
          <section className={styles.recoSnapshot}>
            <div className={styles.recoMetric}>
              <span className={styles.recoMetricLabel}>Overall</span>
              <strong>{formatShare(snapshot.overall)}</strong>
            </div>
            {ENGINES.map((engine) => (
              <div key={engine} className={styles.recoMetric}>
                <span className={styles.recoMetricLabel}>
                  {engineLabel(engine)}
                </span>
                <strong>{formatShare(snapshot.byEngine[engine])}</strong>
              </div>
            ))}
            <div className={styles.recoMetric}>
              <span className={styles.recoMetricLabel}>
                Opportunity sources
              </span>
              <strong>{snapshot.opportunitySources.length}</strong>
            </div>
            <div className={styles.recoMetric}>
              <span className={styles.recoMetricLabel}>Sample</span>
              <strong>
                {dateLabel.format(new Date(snapshot.startedAt))} ·{" "}
                {snapshot.okCount} answers
              </strong>
            </div>
          </section>

          <div className={styles.recoActions}>
            <button
              type="button"
              className={styles.runButton}
              onClick={generate}
              disabled={busy}
              aria-busy={busy}
            >
              {busy
                ? "Generating…"
                : plan
                  ? "Regenerate plan"
                  : "Generate plan"}
            </button>
            {error ? <p className={styles.error}>{error}</p> : null}
          </div>

          {plan ? (
            <section className={styles.recoSection}>
              <h2 className={styles.recoHeading}>Action plan</h2>
              <p className={styles.summary}>{plan.summary}</p>
              <ol className={styles.recoTaskList}>
                {plan.tasks.map((task) => (
                  <li key={task.title} className={styles.recoTask}>
                    <div className={styles.recoTaskHead}>
                      <strong>{task.title}</strong>
                      <span
                        className={`${styles.recoPriority} ${priorityClass(task.priority)}`}
                      >
                        {task.priority}
                      </span>
                    </div>
                    <p className={styles.recoTaskWhy}>{task.why}</p>
                    <p className={styles.recoTaskAction}>{task.action}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {sources.length > 0 ? (
            <section className={styles.recoSection}>
              <h2 className={styles.recoHeading}>Opportunity sources</h2>
              <p className={styles.summary}>
                Sites cited when competitors appear in answers and your brand
                does not.
              </p>
              <ul className={styles.recoSourceList}>
                {sources.map((source) => (
                  <li key={source.host} className={styles.recoSourceRow}>
                    <div className={styles.recoSourceMain}>
                      <a
                        href={source.exampleUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {source.host}
                      </a>
                      <div className={styles.recoSourceMetaBlock}>
                        <span className={styles.recoSourceMeta}>
                          {source.competitorMentions} competitor citation
                          {source.competitorMentions === 1 ? "" : "s"}
                        </span>
                        {source.competitors.length > 0 ? (
                          <span className={styles.recoSourceCompetitors}>
                            {source.competitors.join(", ")}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {source.exampleTitle ? (
                      <p className={styles.recoSourceTitle}>
                        {source.exampleTitle}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className={styles.summary}>
              No competitor-only citation gaps found in this sample yet.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function priorityClass(priority: "high" | "medium" | "low"): string {
  if (priority === "high") return styles.recoPriorityHigh;
  if (priority === "low") return styles.recoPriorityLow;
  return styles.recoPriorityMedium;
}

function isPlan(value: unknown): value is OverallRecommendationPlan {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<OverallRecommendationPlan>;
  return (
    typeof record.sampleId === "string" &&
    typeof record.summary === "string" &&
    typeof record.generatedAt === "string" &&
    Array.isArray(record.tasks)
  );
}

function readError(payload: unknown): string {
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
  }
  return "Could not generate recommendations.";
}
