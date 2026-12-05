"use client";

import styles from "@/app/shell/app-chrome.module.css";
import reco from "@/features/recommendations/recommendations.module.css";
import { SourceCard } from "@/features/recommendations/sources/SourceCard";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import {
  type ActionRequirement,
  DisabledActionTip,
} from "@/features/shared/DisabledActionTip";
import { SlidingTabList } from "@/features/shared/SlidingTabList";
import type { OpportunitySourceStatuses } from "@/lib/recommendations/sources/opportunity-source-statuses";
import type { OpportunitySource } from "@/lib/recommendations/sources/recommendation-sources";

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
  sourcesReady,
  sourcesRequirements,
  hasCredit,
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
  sourcesReady: boolean;
  sourcesRequirements: ActionRequirement[];
  hasCredit: boolean;
  onDiscover: () => void;
  onSetListTab: (tab: "open" | "closed") => void;
  onDone: (host: string) => void;
  onClose: (host: string) => void;
}) {
  const sourcesBlocked = !sourcesReady || !hasCredit;
  const isFirstDiscover = sources.length === 0;
  const tipRequirements = [
    ...sourcesRequirements,
    { label: "Get credit", done: hasCredit },
  ];

  return (
    <>
      <div className={reco.recoTabActions}>
        <DisabledActionTip
          action={
            isFirstDiscover ? "discover sources" : "discover more sources"
          }
          requirements={tipRequirements}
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
