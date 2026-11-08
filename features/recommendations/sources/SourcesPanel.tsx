"use client";

import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import {
  scheduleLabel,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import {
  DisabledActionTip,
  type ActionRequirement,
} from "@/features/shared/DisabledActionTip";
import { SourceCard } from "@/features/recommendations/sources/SourceCard";
import type { OpportunitySourceStatuses } from "@/lib/opportunity-source-statuses";
import type { OpportunitySource } from "@/lib/recommendation-sources";
import styles from "@/app/page.module.css";
import reco from "@/features/recommendations/recommendations.module.css";

export function SourcesPanel({
  listTab,
  sources,
  openSources,
  archivedSources,
  sourceStatuses,
  discovering,
  discoverStatus,
  busy,
  updatingSourceHost,
  schedule,
  hasCompetitors,
  competitorRequirements,
  onOpenSchedule,
  onDiscover,
  onSetListTab,
  onDone,
  onClose,
}: {
  listTab: "open" | "closed";
  sources: OpportunitySource[];
  openSources: OpportunitySource[];
  archivedSources: OpportunitySource[];
  sourceStatuses: OpportunitySourceStatuses;
  discovering: boolean;
  discoverStatus: string;
  busy: boolean;
  updatingSourceHost: string | null;
  schedule: ScheduleCadence;
  hasCompetitors: boolean;
  competitorRequirements: ActionRequirement[];
  onOpenSchedule: () => void;
  onDiscover: () => void;
  onSetListTab: (tab: "open" | "closed") => void;
  onDone: (host: string) => void;
  onClose: (host: string) => void;
}) {
  const competitorsBlocked = !hasCompetitors;
  const isFirstDiscover = sources.length === 0;

  return (
    <>
      <div className={reco.recoTabActions}>
        <DisabledActionTip
          requirements={competitorRequirements}
          active={competitorsBlocked}
        >
          <button
            type="button"
            className={`${styles.scheduleButton} ${reco.recoTabActionControl}`}
            onClick={onOpenSchedule}
            disabled={competitorsBlocked}
          >
            <RecurringIcon />
            Running {scheduleLabel(schedule)}
          </button>
        </DisabledActionTip>
        <DisabledActionTip
          requirements={competitorRequirements}
          active={competitorsBlocked}
        >
          <button
            type="button"
            className={`${reco.recoSecondaryButton} ${reco.recoTabActionControl} ${reco.recoTabActionPrimary}`}
            onClick={onDiscover}
            disabled={competitorsBlocked || busy || discovering}
            aria-busy={discovering}
          >
            {discovering
              ? "Discovering…"
              : isFirstDiscover
                ? "Discover Sources"
                : "Discover More Sources"}
          </button>
        </DisabledActionTip>
      </div>
      {discoverStatus ? (
        <p className={reco.recoDiscoverStatus} aria-live="polite">
          {discoverStatus}
        </p>
      ) : null}

      <section className={reco.recoPanel}>
        <div
          className={`${styles.tabList} ${styles.answerTabs}`}
          role="tablist"
          aria-label="Source lists"
        >
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={listTab === "open"}
            onClick={() => onSetListTab("open")}
          >
            Sources
          </button>
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={listTab === "closed"}
            onClick={() => onSetListTab("closed")}
          >
            Closed
          </button>
        </div>

        <div className={reco.recoSection} role="tabpanel">
          {listTab === "open" ? (
            openSources.length > 0 ? (
              <ul className={reco.recoSourceList}>
                {openSources.map((source) => (
                  <SourceCard
                    key={source.host}
                    source={source}
                    busy={updatingSourceHost === source.host}
                    onDone={() => onDone(source.host)}
                    onClose={() => onClose(source.host)}
                  />
                ))}
              </ul>
            ) : sources.length > 0 ? (
              <p className={styles.summary}>No open sources. Review Closed.</p>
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
      </section>
    </>
  );
}
