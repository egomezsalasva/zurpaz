"use client";

import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import {
  scheduleLabel,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import {
  DisabledActionTip,
  type ActionRequirement,
} from "@/features/shared/DisabledActionTip";
import { SourceCard } from "@/features/recommendations/sources/SourceCard";
import { SlidingTabList } from "@/features/shared/SlidingTabList";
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
  sourcesReady,
  sourcesRequirements,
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
  sourcesReady: boolean;
  sourcesRequirements: ActionRequirement[];
  onOpenSchedule: () => void;
  onDiscover: () => void;
  onSetListTab: (tab: "open" | "closed") => void;
  onDone: (host: string) => void;
  onClose: (host: string) => void;
}) {
  const sourcesBlocked = !sourcesReady;
  const isFirstDiscover = sources.length === 0;

  return (
    <>
      <div className={reco.recoTabActions}>
        <DisabledActionTip
          action="schedule updates"
          requirements={sourcesRequirements}
          active={sourcesBlocked}
        >
          <button
            type="button"
            className={`${styles.scheduleButton} ${reco.recoTabActionControl}`}
            onClick={onOpenSchedule}
            disabled={sourcesBlocked}
          >
            <RecurringIcon />
            Running {scheduleLabel(schedule)}
          </button>
        </DisabledActionTip>
        <DisabledActionTip
          action={
            isFirstDiscover ? "discover sources" : "discover more sources"
          }
          requirements={sourcesRequirements}
          active={sourcesBlocked}
        >
          <button
            type="button"
            className={`${reco.recoSecondaryButton} ${reco.recoTabActionControl} ${reco.recoTabActionPrimary}`}
            onClick={onDiscover}
            disabled={sourcesBlocked || busy || discovering}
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
        <SlidingTabList
          activeKey={listTab}
          aria-label="Source lists"
          className={styles.answerTabs}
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
        </SlidingTabList>

        <div className={reco.recoSection} role="tabpanel">
          {!sourcesReady ? (
            <div className={reco.emptyStepsCard}>
              <ActionRequirementsGuide
                action="discover sources"
                requirements={sourcesRequirements}
                tone="onLight"
              />
            </div>
          ) : listTab === "open" ? (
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
                No opportunity sources yet. Discover sources to find some.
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
