"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  OverallRecommendationBoard,
  TaskStatus,
} from "@/lib/overall-recommendation-fields";
import type {
  OpportunitySourceStatus,
  OpportunitySourceStatuses,
} from "@/lib/opportunity-source-statuses";
import type {
  DiscoveredSourcesStore,
  OpportunitySource,
  RecommendationSnapshot,
} from "@/lib/recommendation-sources";
import {
  createGitlabIssueForTask,
  fetchGitlabStatus,
  syncGitlabIssues,
  type GitlabStatusRepo,
} from "@/lib/gitlab-connection";
import { combinedOpportunitySources } from "@/lib/recommendation-sources";
import { ENGINES, engineLabel } from "@/lib/run-fields";
import { formatShare } from "@/lib/visibility";
import { formatDate, formatTime } from "@/features/shared/dates/date-format";
import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import { Modal } from "@/features/shared/modal/Modal";
import {
  type ScheduleCadence,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";
import { ScheduleModal } from "@/features/shared/schedule/ScheduleModal";
import {
  isBoard,
  isDiscoverEvent,
  isSourceStatusesPayload,
  readError,
} from "@/features/recommendations/recommendations-api";
import { SourceCard } from "@/features/recommendations/source/SourceCard";
import { TaskCard } from "@/features/recommendations/task/TaskCard";
import { TaskMarkdown } from "@/features/recommendations/task/TaskMarkdown";
import { categoryLabel } from "@/features/recommendations/task/task-labels";
import styles from "@/app/page.module.css";
import reco from "@/features/recommendations/recommendations.module.css";
import shared from "@/features/shared/shared.module.css";

export function RecommendationsOverall({
  page,
  snapshot,
  initialBoard,
  initialDiscovered,
  discoveredAt,
  initialSourceStatuses,
}: {
  page: "action-plan" | "sources";
  snapshot: RecommendationSnapshot | null;
  initialBoard: OverallRecommendationBoard | null;
  initialDiscovered: OpportunitySource[];
  discoveredAt: string | null;
  initialSourceStatuses: OpportunitySourceStatuses;
}) {
  const [board, setBoard] = useState(initialBoard);
  const [discovered, setDiscovered] = useState(initialDiscovered);
  const [lastDiscoveredAt, setLastDiscoveredAt] = useState(discoveredAt);
  const [sourceStatuses, setSourceStatuses] = useState(initialSourceStatuses);
  const [busy, setBusy] = useState<"expand" | "strategy" | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discoverStatus, setDiscoverStatus] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [updatingSourceHost, setUpdatingSourceHost] = useState<string | null>(
    null,
  );
  const [error, setError] = useState("");
  const searchParams = useSearchParams();
  const router = useRouter();
  const listTab =
    searchParams.get("tab") === "closed" ? "closed" : ("open" as const);
  const pagePath =
    page === "sources"
      ? "/recommendations/sources"
      : "/recommendations/action-plan";
  const [gitlabReady, setGitlabReady] = useState(false);
  const [gitlabConnected, setGitlabConnected] = useState(false);
  const [gitlabRepos, setGitlabRepos] = useState<GitlabStatusRepo[]>([]);
  const [gitlabTaskId, setGitlabTaskId] = useState<string | null>(null);
  const [gitlabProjectId, setGitlabProjectId] = useState<number | null>(null);
  const [gitlabCreating, setGitlabCreating] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void fetchGitlabStatus()
      .then((status) => {
        if (cancelled) return;
        setGitlabRepos(status.selectedRepos);
        setGitlabConnected(status.connected);
        setGitlabReady(status.connected && status.selectedRepos.length > 0);
      })
      .catch(() => {
        if (!cancelled) {
          setGitlabConnected(false);
          setGitlabReady(false);
          setGitlabRepos([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (page !== "action-plan" || !gitlabConnected) return;
    let cancelled = false;

    async function syncFromGitlab() {
      try {
        const payload = await syncGitlabIssues();
        if (cancelled) return;
        if (payload.board && isBoard(payload.board)) {
          setBoard(payload.board);
        }
      } catch {
        // Ignore sync errors; local board stays as-is.
      }
    }

    void syncFromGitlab();
    const timer = window.setInterval(() => {
      void syncFromGitlab();
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [page, gitlabConnected]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedules, setSchedules] = useState<
    Record<"action-plan" | "sources", ScheduleCadence>
  >({
    "action-plan": "daily",
    sources: "daily",
  });
  const [draftSchedule, setDraftSchedule] = useState<ScheduleCadence>("daily");
  const schedule = schedules[page];

  function setListTab(tab: "open" | "closed") {
    const href = tab === "closed" ? `${pagePath}?tab=closed` : pagePath;
    router.replace(href, { scroll: false });
  }

  // Strategy UI temporarily disabled
  // const [strategyPrompt, setStrategyPrompt] = useState("");
  // const [revisingStrategy, setRevisingStrategy] = useState(false);

  const openTasks = board?.tasks.filter((task) => task.status === "open") ?? [];
  // const strategyText = board?.plan || board?.summary || "";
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

  const openSources = useMemo(
    () =>
      sources.filter((source) => !sourceStatuses[source.host.toLowerCase()]),
    [sources, sourceStatuses],
  );

  const archivedSources = useMemo(
    () =>
      sources.filter((source) => {
        const status = sourceStatuses[source.host.toLowerCase()];
        return status === "done" || status === "closed";
      }),
    [sources, sourceStatuses],
  );

  async function generate(mode: "expand" | "strategy") {
    if (!snapshot || busy || discovering) return;
    setBusy(mode);
    setError("");
    try {
      const response = await fetch("/api/recommendations/overall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId: snapshot.sampleId, mode }),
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
      setBusy(null);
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

  // Strategy UI temporarily disabled
  // async function reviseStrategyFromPrompt() { ... }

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

  async function setSourceStatus(
    host: string,
    status: OpportunitySourceStatus,
  ) {
    if (updatingSourceHost) return;
    setUpdatingSourceHost(host);
    setError("");
    try {
      const response = await fetch("/api/recommendations/sources/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host, status }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload));
        return;
      }
      if (!isSourceStatusesPayload(payload)) {
        setError("Unexpected response from the source status API.");
        return;
      }
      setSourceStatuses(payload.statuses);
    } catch {
      setError("Could not update that source.");
    } finally {
      setUpdatingSourceHost(null);
    }
  }

  function startGitlabIssue(taskId: string) {
    if (gitlabCreating || updatingId) return;
    const task = board?.tasks.find((item) => item.id === taskId);
    if (!task || task.gitlab) return;
    if (gitlabRepos.length === 1) {
      void createGitlabIssue(taskId, gitlabRepos[0].id);
      return;
    }
    setGitlabTaskId(taskId);
    setGitlabProjectId(gitlabRepos[0]?.id ?? null);
  }

  async function createGitlabIssue(taskId: string, projectId: number) {
    if (gitlabCreating) return;
    setGitlabCreating(true);
    setUpdatingId(taskId);
    setError("");
    try {
      const payload = await createGitlabIssueForTask({ taskId, projectId });
      if (!isBoard(payload.board)) {
        setError("Unexpected response from the GitLab issues API.");
        return;
      }
      setBoard(payload.board as OverallRecommendationBoard);
      setGitlabTaskId(null);
      setGitlabProjectId(null);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Could not create GitLab issue.",
      );
    } finally {
      setGitlabCreating(false);
      setUpdatingId(null);
    }
  }

  async function unlinkGitlabIssue(id: string) {
    if (updatingId) return false;
    setUpdatingId(id);
    setError("");
    try {
      const response = await fetch("/api/recommendations/overall", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, unlinkGitlab: true }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload));
        return false;
      }
      if (!isBoard(payload)) {
        setError("Unexpected response from the recommendations API.");
        return false;
      }
      setBoard(payload);
      return true;
    } catch {
      setError("Could not unlink that GitLab issue.");
      return false;
    } finally {
      setUpdatingId(null);
    }
  }

  async function saveTaskContent(
    id: string,
    content: { title: string; why: string; action: string },
  ) {
    if (updatingId) return false;
    setUpdatingId(id);
    setError("");
    try {
      const response = await fetch("/api/recommendations/overall", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...content }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(readError(payload));
        return false;
      }
      if (!isBoard(payload)) {
        setError("Unexpected response from the recommendations API.");
        return false;
      }
      setBoard(payload);
      return true;
    } catch {
      setError("Could not update that task.");
      return false;
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className={styles.stack}>
      {!snapshot ? (
        <p className={styles.summary}>
          Run visibility first to unlock overall recommendations.
        </p>
      ) : (
        <section className={styles.recoSnapshot}>
          <div className={styles.recoMetric}>
            <MetricLabel tip="Brand mention rate across all engines">
              Overall Visibility
            </MetricLabel>
            <strong>{formatShare(snapshot.overall)}</strong>
          </div>
          <div className={styles.recoMetricDivider} aria-hidden />
          {ENGINES.map((engine) => (
            <div key={engine} className={styles.recoMetric}>
              <MetricLabel tip={`Brand mention rate on ${engineLabel(engine)}`}>
                {engineLabel(engine)}
              </MetricLabel>
              <strong>{formatShare(snapshot.byEngine[engine])}</strong>
            </div>
          ))}
          <div className={styles.recoMetricDivider} aria-hidden />
          <div className={styles.recoMetric}>
            <MetricLabel tip="When the action plan was last generated (UTC)">
              Action Plan
            </MetricLabel>
            {board?.updatedAt ? (
              <strong className={styles.recoMetricDateTime}>
                <span>{formatDate(board.updatedAt)}</span>
                <span>{`${formatTime(board.updatedAt)} UTC`}</span>
              </strong>
            ) : (
              <strong className={styles.recoMetricDateTime}>
                <span>—</span>
              </strong>
            )}
          </div>
          <div className={styles.recoMetric}>
            <MetricLabel tip="Last opportunity-source discovery (UTC)">
              Sources
            </MetricLabel>
            {lastDiscoveredAt ? (
              <strong className={styles.recoMetricDateTime}>
                <span>{formatDate(lastDiscoveredAt)}</span>
                <span>{`${formatTime(lastDiscoveredAt)} UTC`}</span>
              </strong>
            ) : (
              <strong className={styles.recoMetricDateTime}>
                <span>—</span>
              </strong>
            )}
          </div>
        </section>
      )}

      {error ? <p className={styles.error}>{error}</p> : null}

      {page === "action-plan" ? (
        <div className={styles.recoTabActions}>
          <button
            type="button"
            className={styles.scheduleButton}
            onClick={() => {
              setDraftSchedule(schedule);
              setScheduleOpen(true);
            }}
          >
            <RecurringIcon />
            Running {scheduleLabel(schedule)}
          </button>
          <button
            type="button"
            className={styles.runButton}
            onClick={() => generate("expand")}
            disabled={!snapshot || Boolean(busy) || discovering}
            aria-busy={busy === "expand"}
          >
            {busy === "expand" ? "Expanding…" : "Expand Action Plan"}
          </button>
        </div>
      ) : (
        <>
          <div className={styles.recoTabActions}>
            <button
              type="button"
              className={styles.scheduleButton}
              onClick={() => {
                setDraftSchedule(schedule);
                setScheduleOpen(true);
              }}
            >
              <RecurringIcon />
              Running {scheduleLabel(schedule)}
            </button>
            <button
              type="button"
              className={styles.recoSecondaryButton}
              onClick={discoverSources}
              disabled={Boolean(busy) || discovering}
              aria-busy={discovering}
            >
              {discovering ? "Discovering…" : "Discover More Sources"}
            </button>
          </div>
          {discoverStatus ? (
            <p className={styles.recoDiscoverStatus} aria-live="polite">
              {discoverStatus}
            </p>
          ) : null}
        </>
      )}

      <section className={styles.recoPanel}>
        <div
          className={`${styles.tabList} ${styles.answerTabs}`}
          role="tablist"
          aria-label={page === "sources" ? "Source lists" : "Action plan lists"}
        >
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={listTab === "open"}
            onClick={() => setListTab("open")}
          >
            {page === "sources" ? "Sources" : "Action Plan"}
          </button>
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={listTab === "closed"}
            onClick={() => setListTab("closed")}
          >
            Closed
          </button>
        </div>

        {page === "action-plan" ? (
          <div className={styles.recoSection} role="tabpanel">
            {!snapshot ? (
              <p className={styles.summary}>
                Run visibility first to unlock the plan.
              </p>
            ) : listTab === "open" ? (
              <div className={styles.recoPlanTasks}>
                {openTasks.length > 0 ? (
                  <ol className={reco.recoTaskList}>
                    {openTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        busy={updatingId === task.id}
                        gitlabConnected={gitlabReady}
                        onDone={() => setTaskStatus(task.id, "done")}
                        onClose={() => setTaskStatus(task.id, "closed")}
                        onGitlab={() => startGitlabIssue(task.id)}
                        onUnlinkGitlab={() => unlinkGitlabIssue(task.id)}
                        onSave={(content) => saveTaskContent(task.id, content)}
                      />
                    ))}
                  </ol>
                ) : board && board.tasks.length > 0 ? (
                  <p className={styles.summary}>
                    No open tasks. Expand the plan or review Closed.
                  </p>
                ) : (
                  <p className={styles.summary}>
                    No tasks yet. Expand the action plan to generate some.
                  </p>
                )}
              </div>
            ) : archivedTasks.length > 0 ? (
              <ol className={reco.recoTaskList}>
                {archivedTasks.map((task) => (
                  <li
                    key={task.id}
                    className={`${reco.recoTask} ${reco.recoTaskArchived}`}
                  >
                    <div className={reco.recoTaskHead}>
                      <strong>{task.title}</strong>
                      <span className={reco.recoTaskBadges}>
                        <span className={reco.recoCategory}>
                          {categoryLabel(task.category)}
                        </span>
                        <span
                          className={
                            task.status === "done"
                              ? `${reco.recoStatusPill} ${reco.recoStatusDone}`
                              : reco.recoStatusPill
                          }
                        >
                          {task.status === "done" ? "Done" : "Closed"}
                        </span>
                        {task.closedFromGitlab ? (
                          <span
                            className={`${reco.recoStatusPill} ${reco.recoStatusGitlab}`}
                          >
                            Closed From Gitlab
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <TaskMarkdown
                      text={task.why}
                      className={reco.recoTaskWhy}
                    />
                    <TaskMarkdown
                      text={task.action}
                      className={reco.recoTaskAction}
                    />
                    <div className={reco.recoTaskActions}>
                      <div className={reco.recoTaskActionsEnd}>
                        <button
                          type="button"
                          className={reco.recoTaskButton}
                          onClick={() => setTaskStatus(task.id, "open")}
                          disabled={updatingId === task.id}
                        >
                          {updatingId === task.id ? "Reopening…" : "Reopen"}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.summary}>No closed tasks yet.</p>
            )}
          </div>
        ) : (
          <div className={styles.recoSection} role="tabpanel">
            {listTab === "open" ? (
              openSources.length > 0 ? (
                <ul className={reco.recoSourceList}>
                  {openSources.map((source) => (
                    <SourceCard
                      key={source.host}
                      source={source}
                      busy={updatingSourceHost === source.host}
                      onDone={() => setSourceStatus(source.host, "done")}
                      onClose={() => setSourceStatus(source.host, "closed")}
                    />
                  ))}
                </ul>
              ) : sources.length > 0 ? (
                <p className={styles.summary}>
                  No open sources. Review Closed.
                </p>
              ) : (
                <p className={styles.summary}>
                  No opportunity sources yet. Run visibility and/or Discover
                  sources.
                </p>
              )
            ) : archivedSources.length > 0 ? (
              <ul className={reco.recoSourceList}>
                {archivedSources.map((source) => (
                  <SourceCard
                    key={source.host}
                    source={source}
                    archivedStatus={
                      sourceStatuses[source.host.toLowerCase()] ?? "done"
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className={styles.summary}>No closed sources yet.</p>
            )}
          </div>
        )}
      </section>

      {scheduleOpen ? (
        <ScheduleModal
          titleId="reco-schedule-title"
          radioName="reco-schedule"
          copy={
            page === "sources"
              ? "Choose how often to discover more sources."
              : "Choose how often to expand the action plan."
          }
          value={draftSchedule}
          onChange={setDraftSchedule}
          onClose={() => setScheduleOpen(false)}
          onSave={() => {
            setSchedules((current) => ({
              ...current,
              [page]: draftSchedule,
            }));
            setScheduleOpen(false);
          }}
        />
      ) : null}

      {gitlabTaskId ? (
        <Modal
          title="Create GitLab issue"
          titleId="gitlab-issue-title"
          copy="Choose which selected repository should get this issue."
          closeDisabled={gitlabCreating}
          onClose={() => {
            setGitlabTaskId(null);
            setGitlabProjectId(null);
          }}
          actions={
            <>
              <button
                type="button"
                className={shared.modalSecondary}
                disabled={gitlabCreating}
                onClick={() => {
                  setGitlabTaskId(null);
                  setGitlabProjectId(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className={shared.modalPrimary}
                disabled={gitlabCreating || gitlabProjectId === null}
                onClick={() => {
                  if (gitlabTaskId && gitlabProjectId !== null) {
                    void createGitlabIssue(gitlabTaskId, gitlabProjectId);
                  }
                }}
              >
                <img
                  src="/brands/gitlab.svg"
                  alt=""
                  width={14}
                  height={14}
                  className={reco.recoGitlabLogo}
                />
                {gitlabCreating ? "Creating…" : "Create issue"}
              </button>
            </>
          }
        >
          <div className={shared.optionList} role="radiogroup">
            {gitlabRepos.map((repo) => {
              const checked = gitlabProjectId === repo.id;
              return (
                <label
                  key={repo.id}
                  className={`${shared.optionRow}${
                    checked ? ` ${shared.optionRowActive}` : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="gitlab-issue-project"
                    checked={checked}
                    disabled={gitlabCreating}
                    onChange={() => setGitlabProjectId(repo.id)}
                  />
                  <span className={shared.optionRowLabel}>
                    {repo.pathWithNamespace}
                  </span>
                </label>
              );
            })}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function MetricLabel({ tip, children }: { tip: string; children: ReactNode }) {
  return (
    <span className={styles.recoMetricLabel}>
      {children}
      <span className={styles.recoMetricInfo}>
        <button
          type="button"
          className={styles.recoMetricInfoButton}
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
        <span className={styles.recoMetricTip} role="tooltip">
          {tip}
        </span>
      </span>
    </span>
  );
}
