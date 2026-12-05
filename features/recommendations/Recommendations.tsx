"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { useCredits } from "@/app/shell/credits-provider";
import { ActionPlan } from "@/features/recommendations/action-plan/ActionPlan";
import {
  isBoard,
  isDiscoverEvent,
  isSourceStatusesPayload,
  readError,
} from "@/features/recommendations/api/recommendations-api";
import { RecommendationsOverview } from "@/features/recommendations/overview/RecommendationsOverview";
import { SourcesPanel } from "@/features/recommendations/sources/SourcesPanel";
import type {
  OpportunitySourceStatus,
  OpportunitySourceStatuses,
} from "@/lib/recommendations/sources/opportunity-source-statuses";
import type {
  OverallRecommendationBoard,
  TaskStatus,
} from "@/lib/recommendations/overall/fields";
import type {
  OpportunitySource,
  RecommendationSnapshot,
} from "@/lib/recommendations/sources/recommendation-sources";
import { combinedOpportunitySources } from "@/lib/recommendations/sources/recommendation-sources";

const BRAND_NAME_REQUIREMENT = {
  label: "Set your brand name",
  href: "/settings/brand",
} as const;

const PROMPTS_REQUIREMENT = {
  label: "Add active prompts",
  href: "/prompts",
} as const;

const VISIBILITY_REQUIREMENT = {
  label: "Run Brand Visibility",
  href: "/dashboard/visibility",
} as const;

const COMPETITORS_REQUIREMENT = {
  label: "Add competitors",
  href: "/settings/competitors",
} as const;

export function Recommendations({
  page,
  snapshot,
  initialBoard,
  initialDiscovered,
  discoveredAt,
  initialSourceStatuses,
  hasBrandName,
  hasBrandDomain,
  hasActivePrompts,
  competitorCount,
}: {
  page: "action-plan" | "sources";
  snapshot: RecommendationSnapshot | null;
  initialBoard: OverallRecommendationBoard | null;
  initialDiscovered: OpportunitySource[];
  discoveredAt: string | null;
  initialSourceStatuses: OpportunitySourceStatuses;
  hasBrandName: boolean;
  hasBrandDomain: boolean;
  hasActivePrompts: boolean;
  competitorCount: number;
}) {
  const { credits } = useCredits();
  const hasCredit = credits.balanceUsd > 0;
  const hasCompetitors = competitorCount > 0;
  const snapshotReady = Boolean(snapshot);
  const sourcesRequirements = [
    { ...BRAND_NAME_REQUIREMENT, done: hasBrandName },
    { ...PROMPTS_REQUIREMENT, done: hasActivePrompts },
    { ...VISIBILITY_REQUIREMENT, done: snapshotReady },
    { ...COMPETITORS_REQUIREMENT, done: hasCompetitors },
  ];
  const actionPlanRequirements = sourcesRequirements;
  const actionPlanReady = actionPlanRequirements.every(
    (requirement) => requirement.done,
  );
  const sourcesReady = actionPlanReady;
  const [board, setBoard] = useState(initialBoard);
  const [discovered, setDiscovered] = useState(initialDiscovered);
  const [lastDiscoveredAt, setLastDiscoveredAt] = useState(discoveredAt);
  const [sourceStatuses, setSourceStatuses] = useState(initialSourceStatuses);
  // Soft nav / org switch can reuse this client tree with another workspace's data.
  const [serverSnapshot, setServerSnapshot] = useState({
    board: initialBoard,
    discovered: initialDiscovered,
    discoveredAt,
    sourceStatuses: initialSourceStatuses,
  });
  if (
    initialBoard !== serverSnapshot.board ||
    initialDiscovered !== serverSnapshot.discovered ||
    discoveredAt !== serverSnapshot.discoveredAt ||
    initialSourceStatuses !== serverSnapshot.sourceStatuses
  ) {
    setServerSnapshot({
      board: initialBoard,
      discovered: initialDiscovered,
      discoveredAt,
      sourceStatuses: initialSourceStatuses,
    });
    setBoard(initialBoard);
    setDiscovered(initialDiscovered);
    setLastDiscoveredAt(discoveredAt);
    setSourceStatuses(initialSourceStatuses);
  }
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
  function setListTab(tab: "open" | "closed") {
    const href = tab === "closed" ? `${pagePath}?tab=closed` : pagePath;
    router.replace(href, { scroll: false });
  }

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
    if (!snapshot || busy || discovering || !hasCredit) return;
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
    if (discovering || busy || !hasCredit) return;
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
        <RecommendationsOverview
          snapshot={snapshot}
          boardUpdatedAt={board?.updatedAt}
          lastDiscoveredAt={lastDiscoveredAt}
        />
      )}

      {error ? <p className={styles.error}>{error}</p> : null}

      {page === "action-plan" ? (
        <ActionPlan
          listTab={listTab}
          board={board}
          openTasks={openTasks}
          archivedTasks={archivedTasks}
          busyExpand={busy === "expand"}
          discovering={discovering}
          updatingId={updatingId}
          actionPlanReady={actionPlanReady}
          actionPlanRequirements={actionPlanRequirements}
          hasBrandDomain={hasBrandDomain}
          hasCredit={hasCredit}
          onExpand={() => void generate("expand")}
          onSetListTab={setListTab}
          onDone={(id) => void setTaskStatus(id, "done")}
          onClose={(id) => void setTaskStatus(id, "closed")}
          onSave={saveTaskContent}
          onReopen={(id) => void setTaskStatus(id, "open")}
        />
      ) : (
        <SourcesPanel
          listTab={listTab}
          sources={sources}
          openSources={openSources}
          archivedSources={archivedSources}
          sourceStatuses={sourceStatuses}
          discovering={discovering}
          discoverStatus={discoverStatus}
          busy={Boolean(busy)}
          updatingSourceHost={updatingSourceHost}
          sourcesReady={sourcesReady}
          sourcesRequirements={sourcesRequirements}
          hasCredit={hasCredit}
          onDiscover={() => void discoverSources()}
          onSetListTab={setListTab}
          onDone={(host) => void setSourceStatus(host, "done")}
          onClose={(host) => void setSourceStatus(host, "closed")}
        />
      )}
    </div>
  );
}
