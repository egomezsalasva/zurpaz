"use client";

import { useMemo, useState } from "react";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
  TaskCategory,
  TaskStatus,
} from "@/lib/overall-recommendation-fields";
import type {
  DiscoveredSourcesStore,
  OpportunitySource,
  RecommendationSnapshot,
} from "@/lib/recommendation-sources";
import { combinedOpportunitySources } from "@/lib/recommendation-sources";
import { ENGINES, engineLabel } from "@/lib/run-fields";
import { formatShare } from "@/lib/visibility";
import styles from "@/app/page.module.css";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const CATEGORY_LABEL: Record<TaskCategory, string> = {
  web: "Web",
  docs: "Docs",
  content: "Content",
  listings: "Listings",
  prompts: "Prompts",
};

export function RecommendationsOverall({
  snapshot,
  initialBoard,
  initialDiscovered,
  discoveredAt,
}: {
  snapshot: RecommendationSnapshot | null;
  initialBoard: OverallRecommendationBoard | null;
  initialDiscovered: OpportunitySource[];
  discoveredAt: string | null;
}) {
  const [board, setBoard] = useState(initialBoard);
  const [discovered, setDiscovered] = useState(initialDiscovered);
  const [lastDiscoveredAt, setLastDiscoveredAt] = useState(discoveredAt);
  const [busy, setBusy] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discoverStatus, setDiscoverStatus] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [panelTab, setPanelTab] = useState<"plan" | "sources">("plan");

  const openTasks = board?.tasks.filter((task) => task.status === "open") ?? [];
  const archivedTasks =
    board?.tasks.filter(
      (task) => task.status === "done" || task.status === "closed",
    ) ?? [];

  const sources = useMemo(
    () =>
      combinedOpportunitySources({
        runSources: snapshot?.opportunitySources ?? [],
        discovered,
        limit: 40,
      }),
    [snapshot, discovered],
  );

  async function generate() {
    if (!snapshot || busy || discovering) return;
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
      if (!isBoard(payload)) {
        setError("Unexpected response from the recommendations API.");
        return;
      }
      setBoard(payload);
    } catch {
      setError("Could not reach the recommendations API.");
    } finally {
      setBusy(false);
    }
  }

  async function discoverSources() {
    if (discovering || busy) return;
    setDiscovering(true);
    setDiscoverStatus("Starting discovery…");
    setError("");
    try {
      const response = await fetch("/api/recommendations/sources/discover", {
        method: "POST",
      });
      if (!response.ok || !response.body) {
        setError("Could not start source discovery.");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (!finished) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let event: unknown;
          try {
            event = JSON.parse(trimmed);
          } catch {
            continue;
          }
          if (!isDiscoverEvent(event)) continue;
          if (event.type === "progress") {
            const { step, total, message, hostsFound } = event.progress;
            setDiscoverStatus(
              total > 0
                ? `${message} (${step}/${total}${hostsFound > 0 ? ` · ${hostsFound} hosts` : ""})`
                : message,
            );
            continue;
          }
          if (event.type === "error") {
            setError(event.error);
            finished = true;
            break;
          }
          if (event.type === "done") {
            setDiscovered(event.store.sources);
            setLastDiscoveredAt(event.store.discoveredAt);
            setDiscoverStatus(
              `Done · ${event.store.sources.length} opportunity sources`,
            );
            finished = true;
            break;
          }
        }
      }
    } catch {
      setError("Could not discover competitor sources.");
      setDiscoverStatus("");
    } finally {
      setDiscovering(false);
    }
  }

  async function setTaskStatus(id: string, status: TaskStatus) {
    if (updatingId) return;
    setUpdatingId(id);
    setError("");
    try {
      const response = await fetch("/api/recommendations/overall", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload));
        return;
      }
      if (!isBoard(payload)) {
        setError("Unexpected response from the recommendations API.");
        return;
      }
      setBoard(payload);
    } catch {
      setError("Could not update that task.");
    } finally {
      setUpdatingId(null);
    }
  }

  const generateLabel = busy
    ? "Generating…"
    : board && board.tasks.length > 0
      ? "Generate more"
      : "Generate plan";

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
            <span className={styles.recoMetricLabel}>Opportunity sources</span>
            <strong>{sources.length}</strong>
          </div>
          <div className={styles.recoMetric}>
            <span className={styles.recoMetricLabel}>Answers</span>
            <strong>{snapshot.okCount}</strong>
          </div>
          <div className={styles.recoMetric}>
            <span className={styles.recoMetricLabel}>Sample</span>
            <strong>{dateLabel.format(new Date(snapshot.startedAt))}</strong>
          </div>
        </section>
      )}

      {error ? <p className={styles.error}>{error}</p> : null}

      <section className={styles.recoPanel}>
        <div
          className={`${styles.tabList} ${styles.answerTabs}`}
          role="tablist"
          aria-label="Recommendations panels"
        >
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={panelTab === "plan"}
            onClick={() => setPanelTab("plan")}
          >
            Action plan
          </button>
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={panelTab === "sources"}
            onClick={() => setPanelTab("sources")}
          >
            Opportunity sources
          </button>
        </div>

        {panelTab === "plan" ? (
          <div className={styles.recoSection} role="tabpanel">
            {!snapshot ? (
              <p className={styles.summary}>
                Run visibility first to unlock the action plan.
              </p>
            ) : (
              <>
                <p className={styles.summary}>
                  {board?.summary
                    ? board.summary
                    : "Generate a plan from this sample’s visibility and opportunity sources."}
                </p>
                <div className={styles.recoTabActions}>
                  <button
                    type="button"
                    className={styles.runButton}
                    onClick={generate}
                    disabled={busy || discovering}
                    aria-busy={busy}
                  >
                    {generateLabel}
                  </button>
                </div>
                {openTasks.length > 0 ? (
                  <ol className={styles.recoTaskList}>
                    {openTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        busy={updatingId === task.id}
                        onDone={() => setTaskStatus(task.id, "done")}
                        onClose={() => setTaskStatus(task.id, "closed")}
                      />
                    ))}
                  </ol>
                ) : board && board.tasks.length > 0 ? (
                  <p className={styles.summary}>
                    No open tasks. Generate more or review the archive below.
                  </p>
                ) : null}
                {archivedTasks.length > 0 ? (
                  <div className={styles.recoArchive}>
                    <h3 className={styles.recoHeading}>Archive</h3>
                    <p className={styles.summary}>
                      Done and closed tasks stay here so Generate more won’t
                      suggest them again.
                    </p>
                    <ol className={styles.recoTaskList}>
                      {archivedTasks.map((task) => (
                        <li
                          key={task.id}
                          className={`${styles.recoTask} ${styles.recoTaskArchived}`}
                        >
                          <div className={styles.recoTaskHead}>
                            <strong>{task.title}</strong>
                            <span className={styles.recoTaskBadges}>
                              <span className={styles.recoCategory}>
                                {categoryLabel(task.category)}
                              </span>
                              <span className={styles.recoStatus}>
                                {task.status}
                              </span>
                            </span>
                          </div>
                          <p className={styles.recoTaskWhy}>{task.why}</p>
                          <p className={styles.recoTaskAction}>{task.action}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : (
          <div className={styles.recoSection} role="tabpanel">
            <p className={styles.summary}>
              Sites from visibility citations and web discovery where
              competitors appear and your brand does not.
            </p>
            <div className={styles.recoTabActions}>
              <button
                type="button"
                className={styles.recoSecondaryButton}
                onClick={discoverSources}
                disabled={busy || discovering}
                aria-busy={discovering}
              >
                {discovering ? "Discovering…" : "Discover sources"}
              </button>
            </div>
            {discoverStatus ? (
              <p className={styles.recoDiscoverStatus} aria-live="polite">
                {discoverStatus}
              </p>
            ) : null}
            {lastDiscoveredAt ? (
              <p className={styles.recoSourceMeta}>
                Last web discovery{" "}
                {dateLabel.format(new Date(lastDiscoveredAt))} UTC
              </p>
            ) : null}
            {sources.length > 0 ? (
              <ul className={styles.recoSourceList}>
                {sources.map((source) => (
                  <li key={source.host} className={styles.recoSourceRow}>
                    <div className={styles.recoSourceMain}>
                      <div className={styles.recoSourceIdentity}>
                        <a
                          href={source.exampleUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {source.host}
                        </a>
                        <span className={styles.recoOriginBadges}>
                          {source.origins.map((origin) => (
                            <span
                              key={origin}
                              className={styles.recoOriginBadge}
                            >
                              {origin === "run" ? "run" : "web"}
                            </span>
                          ))}
                        </span>
                      </div>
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
            ) : (
              <p className={styles.summary}>
                No opportunity sources yet. Run visibility and/or Discover
                sources.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function TaskCard({
  task,
  busy,
  onDone,
  onClose,
}: {
  task: RecommendationTask;
  busy: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  return (
    <li className={styles.recoTask}>
      <div className={styles.recoTaskHead}>
        <strong>{task.title}</strong>
        <span className={styles.recoTaskBadges}>
          <span className={styles.recoCategory}>
            {categoryLabel(task.category)}
          </span>
          <span
            className={`${styles.recoPriority} ${priorityClass(task.priority)}`}
          >
            {task.priority}
          </span>
        </span>
      </div>
      <p className={styles.recoTaskWhy}>{task.why}</p>
      <p className={styles.recoTaskAction}>{task.action}</p>
      <div className={styles.recoTaskActions}>
        <button
          type="button"
          className={styles.recoTaskButton}
          onClick={onDone}
          disabled={busy}
        >
          Done
        </button>
        <button
          type="button"
          className={styles.recoTaskButton}
          onClick={onClose}
          disabled={busy}
        >
          Close
        </button>
      </div>
    </li>
  );
}

function categoryLabel(category: TaskCategory | undefined): string {
  if (category && category in CATEGORY_LABEL) {
    return CATEGORY_LABEL[category];
  }
  return "Web";
}

function priorityClass(priority: "high" | "medium" | "low"): string {
  if (priority === "high") return styles.recoPriorityHigh;
  if (priority === "low") return styles.recoPriorityLow;
  return styles.recoPriorityMedium;
}

function isBoard(value: unknown): value is OverallRecommendationBoard {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<OverallRecommendationBoard>;
  return typeof record.summary === "string" && Array.isArray(record.tasks);
}

function isDiscoveredStore(value: unknown): value is DiscoveredSourcesStore {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<DiscoveredSourcesStore>;
  return (
    typeof record.discoveredAt === "string" && Array.isArray(record.sources)
  );
}

type DiscoverEvent =
  | {
      type: "progress";
      progress: {
        message: string;
        step: number;
        total: number;
        hostsFound: number;
      };
    }
  | { type: "done"; store: DiscoveredSourcesStore }
  | { type: "error"; error: string };

function isDiscoverEvent(value: unknown): value is DiscoverEvent {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.type === "progress") {
    const progress = record.progress;
    if (typeof progress !== "object" || progress === null) return false;
    const row = progress as Record<string, unknown>;
    return (
      typeof row.message === "string" &&
      typeof row.step === "number" &&
      typeof row.total === "number" &&
      typeof row.hostsFound === "number"
    );
  }
  if (record.type === "done") return isDiscoveredStore(record.store);
  if (record.type === "error") return typeof record.error === "string";
  return false;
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
