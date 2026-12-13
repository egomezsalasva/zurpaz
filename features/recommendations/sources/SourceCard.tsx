"use client";

import reco from "@/features/recommendations/recommendations.module.css";
import { SourceContacts } from "@/features/recommendations/sources/SourceContacts";
import type { OpportunitySource } from "@/lib/recommendations/sources/recommendation-sources";

export function SourceCard({
  source,
  busy = false,
  onDone,
  onClose,
  archivedStatus,
}: {
  source: OpportunitySource;
  busy?: boolean;
  onDone?: () => void;
  onClose?: () => void;
  archivedStatus?: string;
}) {
  const archived = archivedStatus !== undefined;

  return (
    <li
      className={
        archived
          ? `${reco.recoSourceRow} ${reco.recoTaskArchived}`
          : reco.recoSourceRow
      }
    >
      <div className={reco.recoSourceMain}>
        <div className={reco.recoSourceIdentity}>
          <a href={source.exampleUrl} target="_blank" rel="noreferrer">
            {source.host}
          </a>
          <span className={reco.recoOriginBadges}>
            {archived ? (
              <span className={reco.recoStatus}>{archivedStatus}</span>
            ) : (
              source.origins.map((origin) => (
                <span key={origin} className={reco.recoOriginBadge}>
                  {origin === "run" ? "run" : "web"}
                </span>
              ))
            )}
          </span>
        </div>
        <div className={reco.recoSourceMetaBlock}>
          {source.competitors.length > 0 ? (
            <>
              <span className={reco.recoSourceMeta}>
                {source.competitorMentions} competitor citation
                {source.competitorMentions === 1 ? "" : "s"}
              </span>
              {!archived ? (
                <span className={reco.recoSourceCompetitors}>
                  {source.competitors.join(", ")}
                </span>
              ) : null}
            </>
          ) : (
            <span className={reco.recoSourceMeta}>Cited in AI answers</span>
          )}
        </div>
      </div>
      {!archived && source.exampleTitle ? (
        <p className={reco.recoSourceTitle}>{source.exampleTitle}</p>
      ) : null}
      {!archived ? <SourceContacts source={source} /> : null}
      {!archived && onDone && onClose ? (
        <div className={reco.recoTaskActions}>
          <div className={reco.recoTaskActionsEnd}>
            <button
              type="button"
              className={reco.recoTaskIconButton}
              onClick={onDone}
              disabled={busy}
              aria-label="Done"
              title="Done"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                aria-hidden="true"
              >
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
              className={reco.recoTaskIconButton}
              onClick={onClose}
              disabled={busy}
              aria-label="Close"
              title="Close"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                aria-hidden="true"
              >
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
      ) : null}
    </li>
  );
}
