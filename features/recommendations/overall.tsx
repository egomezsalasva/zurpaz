"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
  TaskCategory,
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
import styles from "@/app/page.module.css";

type ScheduleCadence = "daily" | "weekly" | "biweekly";

const SCHEDULE_OPTIONS: {
  value: ScheduleCadence;
  label: string;
  hint: string;
}[] = [
  { value: "daily", label: "Daily", hint: "Once every day" },
  { value: "weekly", label: "Weekly", hint: "Once every week" },
  { value: "biweekly", label: "Biweekly", hint: "Once every two weeks" },
];

function scheduleLabel(cadence: ScheduleCadence): string {
  if (cadence === "weekly") return "Weekly";
  if (cadence === "biweekly") return "Biweekly";
  return "Daily";
}

function RecurringIcon() {
  return (
    <svg
      className={styles.scheduleIcon}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        d="M13.2 8a5.2 5.2 0 0 0-8.9-3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M3.4 2.6v2.6h2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2.8 8a5.2 5.2 0 0 0 8.9 3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M12.6 13.4v-2.6h-2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const dateParts = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

const timeParts = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

function formatDate(value: string | Date): string {
  const parts = dateParts.formatToParts(
    value instanceof Date ? value : new Date(value),
  );
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  return `${day}/${month}/${year}`;
}

function formatTime(value: string | Date): string {
  return timeParts.format(value instanceof Date ? value : new Date(value));
}

function SourceContacts({ source }: { source: OpportunitySource }) {
  const person = source.contacts[0] ?? null;
  const hasContacts =
    Boolean(source.contactEmail) ||
    Boolean(source.contactFormUrl) ||
    Boolean(person);

  if (!hasContacts) return null;

  const personIsLinkedIn =
    person !== null &&
    (person.source === "linkedin" ||
      /linkedin\.com\/in\//i.test(person.profileUrl));

  return (
    <div className={styles.recoSourceContacts}>
      {source.contactEmail ? (
        <a
          className={styles.recoSourceContactLink}
          href={`mailto:${source.contactEmail}`}
        >
          <EmailContactIcon />
          <span>{source.contactEmail}</span>
        </a>
      ) : null}
      {source.contactFormUrl ? (
        <a
          className={styles.recoSourceContactLink}
          href={source.contactFormUrl}
          target="_blank"
          rel="noreferrer"
        >
          <GlobeContactIcon />
          <span>Contact form</span>
        </a>
      ) : null}
      {person ? (
        <a
          className={styles.recoSourceContactLink}
          href={person.profileUrl}
          target="_blank"
          rel="noreferrer"
        >
          {personIsLinkedIn ? <LinkedInContactIcon /> : <GlobeContactIcon />}
          <span>
            {person.name}
            {person.role ? ` · ${person.role}` : ""}
          </span>
        </a>
      ) : null}
    </div>
  );
}

function EmailContactIcon() {
  return (
    <svg
      className={styles.recoSourceContactIcon}
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function GlobeContactIcon() {
  return (
    <svg
      className={styles.recoSourceContactIcon}
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18" />
    </svg>
  );
}

function LinkedInContactIcon() {
  return (
    <svg
      className={styles.recoSourceContactIcon}
      viewBox="0 0 24 24"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.73V1.73C24 .77 23.21 0 22.23 0z"
      />
    </svg>
  );
}

function SourceCard({
  source,
  busy,
  onDone,
  onClose,
}: {
  source: OpportunitySource;
  busy: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  return (
    <li className={styles.recoSourceRow}>
      <div className={styles.recoSourceMain}>
        <div className={styles.recoSourceIdentity}>
          <a href={source.exampleUrl} target="_blank" rel="noreferrer">
            {source.host}
          </a>
          <span className={styles.recoOriginBadges}>
            {source.origins.map((origin) => (
              <span key={origin} className={styles.recoOriginBadge}>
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
        <p className={styles.recoSourceTitle}>{source.exampleTitle}</p>
      ) : null}
      <SourceContacts source={source} />
      <div className={styles.recoTaskActions}>
        <div className={styles.recoTaskActionsEnd}>
          <button
            type="button"
            className={styles.recoTaskIconButton}
            onClick={onDone}
            disabled={busy}
            aria-label="Done"
            title="Done"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M2.5 7.2l3 3 6-6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={styles.recoTaskIconButton}
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            title="Close"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M3.5 3.5l7 7M10.5 3.5l-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </li>
  );
}

const CATEGORY_LABEL: Record<TaskCategory, string> = {
  web: "Web",
  docs: "Docs",
  content: "Content",
  listings: "Listings",
  prompts: "Prompts",
};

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

  useEffect(() => {
    if (!scheduleOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setScheduleOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scheduleOpen]);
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
                  <ol className={styles.recoTaskList}>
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
                        <span
                          className={
                            task.status === "done"
                              ? `${styles.recoStatusPill} ${styles.recoStatusDone}`
                              : styles.recoStatusPill
                          }
                        >
                          {task.status === "done" ? "Done" : "Closed"}
                        </span>
                        {task.closedFromGitlab ? (
                          <span
                            className={`${styles.recoStatusPill} ${styles.recoStatusGitlab}`}
                          >
                            Closed From Gitlab
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <TaskMarkdown
                      text={task.why}
                      className={styles.recoTaskWhy}
                    />
                    <TaskMarkdown
                      text={task.action}
                      className={styles.recoTaskAction}
                    />
                    <div className={styles.recoTaskActions}>
                      <div className={styles.recoTaskActionsEnd}>
                        <button
                          type="button"
                          className={styles.recoTaskButton}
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
                <ul className={styles.recoSourceList}>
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
              <ul className={styles.recoSourceList}>
                {archivedSources.map((source) => {
                  const status =
                    sourceStatuses[source.host.toLowerCase()] ?? "done";
                  return (
                    <li
                      key={source.host}
                      className={`${styles.recoSourceRow} ${styles.recoTaskArchived}`}
                    >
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
                            <span className={styles.recoStatus}>{status}</span>
                          </span>
                        </div>
                        <div className={styles.recoSourceMetaBlock}>
                          <span className={styles.recoSourceMeta}>
                            {source.competitorMentions} competitor citation
                            {source.competitorMentions === 1 ? "" : "s"}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.summary}>No closed sources yet.</p>
            )}
          </div>
        )}
      </section>

      {scheduleOpen ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={() => setScheduleOpen(false)}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reco-schedule-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id="reco-schedule-title">Run schedule</h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                onClick={() => setScheduleOpen(false)}
              >
                ×
              </button>
            </div>
            <p className={styles.modalCopy}>
              {page === "sources"
                ? "Choose how often to discover more sources."
                : "Choose how often to expand the action plan."}
            </p>
            <div
              className={styles.scheduleOptions}
              role="radiogroup"
              aria-label="Schedule cadence"
            >
              {SCHEDULE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={
                    draftSchedule === option.value
                      ? `${styles.scheduleOption} ${styles.scheduleOptionActive}`
                      : styles.scheduleOption
                  }
                >
                  <input
                    type="radio"
                    name="reco-schedule"
                    value={option.value}
                    checked={draftSchedule === option.value}
                    onChange={() => setDraftSchedule(option.value)}
                  />
                  <span className={styles.scheduleOptionLabel}>
                    {option.label}
                  </span>
                  <span className={styles.scheduleOptionHint}>
                    {option.hint}
                  </span>
                </label>
              ))}
            </div>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
                onClick={() => setScheduleOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.modalPrimary}
                onClick={() => {
                  setSchedules((current) => ({
                    ...current,
                    [page]: draftSchedule,
                  }));
                  setScheduleOpen(false);
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {gitlabTaskId ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={() => {
            if (!gitlabCreating) {
              setGitlabTaskId(null);
              setGitlabProjectId(null);
            }
          }}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="gitlab-issue-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id="gitlab-issue-title">Create GitLab issue</h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                disabled={gitlabCreating}
                onClick={() => {
                  setGitlabTaskId(null);
                  setGitlabProjectId(null);
                }}
              >
                ×
              </button>
            </div>
            <p className={styles.modalCopy}>
              Choose which selected repository should get this issue.
            </p>
            <div className={styles.scheduleOptions} role="radiogroup">
              {gitlabRepos.map((repo) => {
                const checked = gitlabProjectId === repo.id;
                return (
                  <label
                    key={repo.id}
                    className={`${styles.scheduleOption}${
                      checked ? ` ${styles.scheduleOptionActive}` : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="gitlab-issue-project"
                      checked={checked}
                      disabled={gitlabCreating}
                      onChange={() => setGitlabProjectId(repo.id)}
                    />
                    <span className={styles.scheduleOptionLabel}>
                      {repo.pathWithNamespace}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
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
                className={styles.modalPrimary}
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
                  className={styles.recoGitlabLogo}
                />
                {gitlabCreating ? "Creating…" : "Create issue"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function stripUrlProtocol(value: string): string {
  return value.replace(/^https?:\/\//i, "");
}

function linkLabel(children: ReactNode, href?: string): ReactNode {
  if (typeof children === "string") {
    return stripUrlProtocol(children);
  }
  if (
    Array.isArray(children) &&
    children.every((part) => typeof part === "string")
  ) {
    return stripUrlProtocol(children.join(""));
  }
  if (
    href &&
    (children === undefined ||
      children === null ||
      children === href ||
      children === stripUrlProtocol(href))
  ) {
    return stripUrlProtocol(href);
  }
  return children;
}

function TaskMarkdown({
  text,
  className,
}: {
  text: string;
  className: string;
}) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {linkLabel(children, href)}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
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

function TaskCard({
  task,
  busy,
  gitlabConnected,
  onDone,
  onClose,
  onGitlab,
  onUnlinkGitlab,
  onSave,
}: {
  task: RecommendationTask;
  busy: boolean;
  gitlabConnected: boolean;
  onDone: () => void;
  onClose: () => void;
  onGitlab: () => void;
  onUnlinkGitlab: () => Promise<boolean>;
  onSave: (content: {
    title: string;
    why: string;
    action: string;
  }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [why, setWhy] = useState(task.why);
  const [action, setAction] = useState(task.action);

  function startEdit() {
    setTitle(task.title);
    setWhy(task.why);
    setAction(task.action);
    setEditing(true);
  }

  function cancelEdit() {
    setTitle(task.title);
    setWhy(task.why);
    setAction(task.action);
    setEditing(false);
  }

  async function saveEdit() {
    const ok = await onSave({ title, why, action });
    if (ok) setEditing(false);
  }

  if (editing) {
    return (
      <li className={styles.recoTask}>
        <div className={styles.recoTaskEdit}>
          <label className={styles.recoTaskEditField}>
            <span>Title</span>
            <input
              className={styles.recoTaskEditInput}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className={styles.recoTaskEditField}>
            <span>Why</span>
            <textarea
              className={styles.recoTaskEditArea}
              value={why}
              rows={3}
              onChange={(event) => setWhy(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className={styles.recoTaskEditField}>
            <span>Action</span>
            <textarea
              className={styles.recoTaskEditArea}
              value={action}
              rows={3}
              onChange={(event) => setAction(event.target.value)}
              disabled={busy}
            />
          </label>
        </div>
        <div className={styles.recoTaskActions}>
          <button
            type="button"
            className={styles.recoTaskButton}
            onClick={() => void saveEdit()}
            disabled={busy || !title.trim() || !why.trim() || !action.trim()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className={styles.recoTaskButton}
            onClick={cancelEdit}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      </li>
    );
  }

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
      <TaskMarkdown text={task.why} className={styles.recoTaskWhy} />
      <TaskMarkdown text={task.action} className={styles.recoTaskAction} />
      <div className={styles.recoTaskActions}>
        <div className={styles.recoTaskActionsStart}>
          <button
            type="button"
            className={styles.recoTaskButton}
            onClick={startEdit}
            disabled={busy}
          >
            Edit
          </button>
          {task.gitlab ? (
            <span className={styles.recoGitlabLinked}>
              <a
                className={styles.recoGitlabButton}
                href={task.gitlab.webUrl}
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src="/brands/gitlab.svg"
                  alt=""
                  width={14}
                  height={14}
                  className={styles.recoGitlabLogo}
                />
                {`Open #${task.gitlab.issueIid}`}
              </a>
              <button
                type="button"
                className={styles.recoGitlabUnlink}
                onClick={() => setUnlinkOpen(true)}
                disabled={busy}
                aria-label="Unlink GitLab issue"
                title="Unlink GitLab issue"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8.5 14.5l-1.2 1.2a3.5 3.5 0 11-4.95-4.95l2.4-2.4a3.5 3.5 0 014.2-.55"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M15.5 9.5l1.2-1.2a3.5 3.5 0 114.95 4.95l-2.4 2.4a3.5 3.5 0 01-4.2.55"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M9.5 9.5l1.25-1.25M13.25 15.75L14.5 14.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                  <path
                    d="M8 16l8-8"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </span>
          ) : gitlabConnected ? (
            <button
              type="button"
              className={styles.recoGitlabButton}
              onClick={onGitlab}
              disabled={busy}
            >
              <img
                src="/brands/gitlab.svg"
                alt=""
                width={14}
                height={14}
                className={styles.recoGitlabLogo}
              />
              {busy ? "Creating…" : "Add Gitlab Issue"}
            </button>
          ) : null}
        </div>
        <div className={styles.recoTaskActionsEnd}>
          <button
            type="button"
            className={styles.recoTaskIconButton}
            onClick={onDone}
            disabled={busy}
            aria-label="Done"
            title="Done"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M2.5 7.2l3 3 6-6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={styles.recoTaskIconButton}
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            title="Close"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M3.5 3.5l7 7M10.5 3.5l-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
      {unlinkOpen ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={() => {
            if (!busy) setUnlinkOpen(false);
          }}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`unlink-gitlab-${task.id}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id={`unlink-gitlab-${task.id}`}>Unlink GitLab issue?</h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                disabled={busy}
                onClick={() => setUnlinkOpen(false)}
              >
                ×
              </button>
            </div>
            <p className={styles.modalCopy}>
              Remove the link from this task to{" "}
              {task.gitlab ? `#${task.gitlab.issueIid}` : "the GitLab issue"}.
              The issue on GitLab will not be deleted. You won’t be able to
              relink this task to that issue. You’ll need to create a new one.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
                disabled={busy}
                onClick={() => setUnlinkOpen(false)}
              >
                Cancel
              </button>
              {task.gitlab ? (
                <a
                  className={styles.modalSecondary}
                  href={task.gitlab.webUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img
                    src="/brands/gitlab.svg"
                    alt=""
                    width={14}
                    height={14}
                    className={styles.recoGitlabLogo}
                  />
                  View issue
                </a>
              ) : null}
              <button
                type="button"
                className={styles.modalPrimary}
                disabled={busy}
                onClick={() => {
                  void onUnlinkGitlab().then((ok) => {
                    if (ok) setUnlinkOpen(false);
                  });
                }}
              >
                {busy ? "Unlinking…" : "Unlink"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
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

function isSourceStatusesPayload(
  value: unknown,
): value is { statuses: OpportunitySourceStatuses } {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.statuses !== "object" || record.statuses === null) {
    return false;
  }
  return true;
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
