"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/app/page.module.css";
import { AnswerMarkdown } from "@/features/dashboard/visibility/answers/AnswerMarkdown";
import {
  sampleCost,
  sampleCostEstimated,
} from "@/features/dashboard/visibility/chart/sample-cost";
import vis from "@/features/dashboard/visibility/visibility.module.css";
import {
  clockLabel,
  dateLabel,
  timeLabel,
} from "@/features/shared/dates/date-format";
import { CheckMarkIcon } from "@/features/shared/icons/CheckMarkIcon";
import { Modal } from "@/features/shared/modal/Modal";
import { SlidingTabList } from "@/features/shared/SlidingTabList";
import shared from "@/features/shared/shared.module.css";
import { type Competitor, competitorAliases } from "@/lib/brand-fields";
import { formatCost } from "@/lib/cost";
import { type MentionRank, mentionRankOf } from "@/lib/mention-rank";
import { answerMentionsAlias, sourceMatchesDomain } from "@/lib/mentions";
import { ENGINE_LOGOS } from "@/lib/models";
import { knownNamesKey } from "@/lib/potential-competitors";
import { isQuotaOrBillingMessage } from "@/lib/rate-limit";
import {
  ENGINES,
  type Engine,
  engineLabel,
  type PotentialCompetitorsCache,
  type Run,
} from "@/lib/run-fields";
import { formatShare, type SamplePoint, shareOf } from "@/lib/visibility";

type RankModalState = {
  runId: string;
  promptText: string;
  engine: Engine;
  rank: MentionRank;
};

type OtherCompetitorsState =
  | { status: "loading" }
  | { status: "ok"; names: string[]; forRunId: string }
  | { status: "error"; message: string; forRunId: string }
  | { status: "hidden"; forRunId: string };

export function AnswersPanel({
  brandNames,
  brandDomains,
  competitors,
  runs,
  samples,
  activeSample,
  answerEngine,
  onAnswerEngineChange,
  newestFirst,
  remainingJobsCount,
  sampleComplete,
  running,
  progress,
  fetchPromptText,
  fetchEngines,
  onRunRemaining,
  onRetryFailedRun,
  onPotentialCompetitorsSaved,
}: {
  brandNames: string[];
  brandDomains: string[];
  competitors: Competitor[];
  runs: Run[];
  samples: SamplePoint[];
  activeSample: SamplePoint;
  answerEngine: Engine;
  onAnswerEngineChange: (engine: Engine) => void;
  newestFirst: Run[];
  remainingJobsCount: number;
  sampleComplete: boolean;
  running: boolean;
  progress: string;
  fetchPromptText: string;
  fetchEngines: Partial<Record<Engine, "pending" | "ok" | "failed">>;
  onRunRemaining: () => void;
  onRetryFailedRun: (run: Run) => Promise<void>;
  onPotentialCompetitorsSaved: (
    runId: string,
    cache: PotentialCompetitorsCache,
  ) => void;
}) {
  const [rankModal, setRankModal] = useState<RankModalState | null>(null);
  const [retryingRunId, setRetryingRunId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<{
    runId: string;
    message: string;
  } | null>(null);
  const engineRuns = newestFirst.filter(
    (run) =>
      run.engine === answerEngine && runInSample(run, activeSample, samples),
  );
  const fetchEngineList = ENGINES.filter(
    (engine) => fetchEngines[engine] !== undefined,
  );
  const pendingEngineCount = fetchEngineList.filter(
    (engine) => fetchEngines[engine] === "pending",
  ).length;
  const brandLabel = brandNames[0] ?? "";
  const knownKey = knownNamesKey([
    ...brandNames,
    ...competitors.flatMap((item) => competitorAliases(item)),
  ]);
  const modalRun = rankModal
    ? runs.find((item) => item.id === rankModal.runId)
    : undefined;

  return (
    <section className={`${styles.card} ${vis.answersCard}`}>
      <div className={vis.answers}>
        <div className={vis.answersHead}>
          <div className={vis.answersHeadMain}>
            <h2>Answers</h2>
            <p className={vis.activeRun}>
              <span suppressHydrationWarning>
                {dateLabel.format(new Date(activeSample.startedAt))}
              </span>
              <span suppressHydrationWarning>
                {clockLabel.format(new Date(activeSample.startedAt))}
              </span>
              {sampleComplete ? (
                <span>
                  {formatCost(sampleCost(activeSample), {
                    estimated: sampleCostEstimated(activeSample),
                  })}
                </span>
              ) : null}
            </p>
          </div>
          {remainingJobsCount > 0 ? (
            <button
              type="button"
              className={vis.runRemainingButton}
              onClick={onRunRemaining}
              disabled={running}
              aria-busy={running}
            >
              {running && progress.startsWith("Remaining") ? (
                <>
                  <span className={vis.spinner} aria-hidden />
                  {progress}
                </>
              ) : (
                `Run remaining (${remainingJobsCount})`
              )}
            </button>
          ) : null}
        </div>
        <SlidingTabList
          activeKey={answerEngine}
          aria-label="Answers by engine"
          className={styles.answerTabs}
        >
          {ENGINES.map((engine) => {
            const hasErrors = runs.some(
              (run) =>
                run.engine === engine &&
                run.status === "failed" &&
                runInSample(run, activeSample, samples),
            );
            return (
              <button
                key={engine}
                type="button"
                className={
                  hasErrors
                    ? `${styles.tab} ${styles.tabHasErrors}`
                    : styles.tab
                }
                role="tab"
                aria-selected={answerEngine === engine}
                aria-label={
                  hasErrors ? `${engineLabel(engine)}, has errors` : undefined
                }
                onClick={() => onAnswerEngineChange(engine)}
              >
                <img
                  src={ENGINE_LOGOS[engine]}
                  alt=""
                  width={14}
                  height={14}
                  className={styles.engineLogo}
                />
                {engineLabel(engine)}
                {hasErrors ? (
                  <span className={styles.tabErrorDot} aria-hidden />
                ) : null}
              </button>
            );
          })}
        </SlidingTabList>
        <div className={vis.runList}>
          {running ? (
            <article className={vis.run} aria-busy="true" aria-live="polite">
              <p className={vis.runMeta}>
                <span>{progress || "Running"}</span>
                <span>
                  {pendingEngineCount > 0
                    ? `${pendingEngineCount} ${pendingEngineCount === 1 ? "engine" : "engines"} pending`
                    : "Finishing"}
                </span>
              </p>
              <p className={vis.promptText}>
                {fetchPromptText || "Fetching answers…"}
              </p>
              {fetchEngineList.length > 0 ? (
                <div className={vis.engineChips}>
                  {fetchEngineList.map((engine) => {
                    const status = fetchEngines[engine] ?? "pending";
                    return (
                      <span
                        key={engine}
                        className={
                          status === "ok"
                            ? `${vis.engineChip} ${vis.engineChipOk}`
                            : status === "failed"
                              ? `${vis.engineChip} ${vis.engineChipFailed}`
                              : `${vis.engineChip} ${vis.engineChipPending}`
                        }
                      >
                        <img
                          src={ENGINE_LOGOS[engine]}
                          alt=""
                          width={12}
                          height={12}
                          className={styles.engineLogo}
                        />
                        {engineLabel(engine)}
                        <span className={vis.engineChipStatus}>
                          {status === "ok"
                            ? "Done"
                            : status === "failed"
                              ? "Failed"
                              : "Pending"}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ) : null}
              <div className={vis.runLoadingBody}>
                <span className={vis.spinner} aria-hidden />
                <span>Waiting for answers…</span>
              </div>
            </article>
          ) : null}
          {engineRuns.length === 0 && !running ? (
            <p className={styles.summary}>No answers yet.</p>
          ) : null}
          {engineRuns.map((run) => {
            const rank =
              run.status === "ok"
                ? mentionRankOf(run.answer, brandNames, competitors)
                : null;
            const promptShare = shareOf(
              runs.filter(
                (item) =>
                  item.promptId === run.promptId && item.engine === run.engine,
              ),
            );
            return (
              <article key={run.id} className={vis.run}>
                <p className={vis.runMeta}>
                  <span className={vis.runMetaMain}>
                    <span>{engineLabel(run.engine)}</span>
                    <time dateTime={run.createdAt} suppressHydrationWarning>
                      {timeLabel.format(new Date(run.createdAt))}
                    </time>
                  </span>
                  <span className={vis.runMetaStatus}>
                    <span className={vis.runMetaStatusRow}>
                      {run.status === "failed" ? (
                        <span
                          className={`${vis.statusPill} ${vis.statusPillFailed}`}
                        >
                          Failed
                        </span>
                      ) : run.mentioned ? (
                        <span
                          className={vis.mentionedCheck}
                          aria-label="Mentioned"
                          title="Mentioned"
                        >
                          <CheckMarkIcon size={13} withCircle={false} />
                        </span>
                      ) : null}
                      <span
                        className={vis.promptRate}
                        tabIndex={0}
                        aria-describedby={`prompt-rate-${run.id}`}
                      >
                        {formatShare(promptShare)}
                        <span
                          id={`prompt-rate-${run.id}`}
                          className={vis.promptRateTip}
                          role="tooltip"
                        >
                          Mentioned {promptShare.mentioned} /{" "}
                          {promptShare.total} runs
                        </span>
                      </span>
                    </span>
                    {rank && rank.brandRank !== null && rank.rankedTotal > 0 ? (
                      <button
                        type="button"
                        className={vis.brandRankButton}
                        onClick={() =>
                          setRankModal({
                            runId: run.id,
                            promptText: run.promptText,
                            engine: run.engine,
                            rank,
                          })
                        }
                      >
                        #{rank.brandRank} of {rank.rankedTotal}
                      </button>
                    ) : null}
                  </span>
                </p>
                <p className={vis.promptText}>{run.promptText}</p>
                {run.status === "failed" ? (
                  <div className={vis.retryFailedRow}>
                    <p className={`${styles.error} ${vis.retryFailedError}`}>
                      {run.error}
                    </p>
                    {run.sampleId ? (
                      <button
                        type="button"
                        className={vis.retryFailedButton}
                        disabled={running || retryingRunId !== null}
                        aria-busy={retryingRunId === run.id}
                        onClick={() => {
                          void (async () => {
                            setRetryError(null);
                            setRetryingRunId(run.id);
                            try {
                              await onRetryFailedRun(run);
                            } catch (error) {
                              setRetryError({
                                runId: run.id,
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "Retry failed.",
                              });
                            } finally {
                              setRetryingRunId(null);
                            }
                          })();
                        }}
                      >
                        {retryingRunId === run.id ? (
                          <>
                            <span className={vis.spinner} aria-hidden />
                            Retrying…
                          </>
                        ) : (
                          "Retry"
                        )}
                      </button>
                    ) : null}
                    {retryError?.runId === run.id ? (
                      <p className={styles.error}>{retryError.message}</p>
                    ) : null}
                  </div>
                ) : (
                  <details className={vis.answerBlock}>
                    <summary className={vis.answerToggle}>
                      Answer
                      {run.citations.length > 0
                        ? ` and ${run.citations.length} ${run.citations.length === 1 ? "source" : "sources"}`
                        : ""}
                    </summary>
                    <AnswerMarkdown text={run.answer} />
                    {run.citations.length > 0 ? (
                      <ul className={vis.citations}>
                        {run.citations.map((citation) => (
                          <li key={citation.url}>
                            <a
                              href={citation.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {citation.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </details>
                )}
                {run.status === "ok" ? (
                  <div className={vis.mentionGroups}>
                    <div className={vis.mentionBadges}>
                      {brandNames.map((name) => (
                        <MentionBadge
                          key={name}
                          name={name}
                          present={answerMentionsAlias(run.answer, name)}
                        />
                      ))}
                    </div>
                    {brandDomains.length > 0 ? (
                      <div className={vis.mentionBadges}>
                        {brandDomains.map((domain) => (
                          <MentionBadge
                            key={domain}
                            name={domain}
                            present={sourceMatchesDomain(
                              run.answer,
                              run.citations.map((citation) => citation.url),
                              domain,
                            )}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>
      {rankModal ? (
        <Modal
          key={rankModal.runId}
          title="Mention order"
          titleId="mention-rank-title"
          copy={
            <>
              <p>
                First-mention order in this {engineLabel(rankModal.engine)}{" "}
                answer among your brand and competitors.
              </p>
              <p className={vis.rankModalPrompt}>{rankModal.promptText}</p>
            </>
          }
          onClose={() => setRankModal(null)}
          actions={
            <button
              type="button"
              className={shared.modalPrimary}
              onClick={() => setRankModal(null)}
            >
              Close
            </button>
          }
        >
          <ol className={vis.rankList}>
            {rankModal.rank.mentionOrder.map((name, index) => {
              const isBrand =
                brandLabel.length > 0 &&
                name.localeCompare(brandLabel, undefined, {
                  sensitivity: "accent",
                }) === 0;
              return (
                <li
                  key={`${rankModal.runId}-${name}`}
                  className={
                    isBrand
                      ? `${vis.rankListItem} ${vis.rankListItemBrand}`
                      : vis.rankListItem
                  }
                >
                  <span className={vis.rankListIndex}>#{index + 1}</span>
                  <span className={vis.rankListName}>{name}</span>
                  {isBrand ? (
                    <span className={vis.rankListTag}>Your brand</span>
                  ) : null}
                </li>
              );
            })}
          </ol>
          <OtherPotentialCompetitors
            runId={rankModal.runId}
            knownKey={knownKey}
            cached={modalRun?.potentialCompetitors ?? null}
            onSaved={onPotentialCompetitorsSaved}
          />
        </Modal>
      ) : null}
    </section>
  );
}

function OtherPotentialCompetitors({
  runId,
  knownKey,
  cached,
  onSaved,
}: {
  runId: string;
  knownKey: string;
  cached: PotentialCompetitorsCache | null;
  onSaved: (runId: string, cache: PotentialCompetitorsCache) => void;
}) {
  const [state, setState] = useState<OtherCompetitorsState>({
    status: "loading",
  });
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const cachedRef = useRef(cached);
  cachedRef.current = cached;

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    const initialCached = cachedRef.current;
    if (initialCached && initialCached.knownKey === knownKey) {
      setState({
        status: "ok",
        names: initialCached.names,
        forRunId: runId,
      });
      return () => {
        cancelled = true;
      };
    }

    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/answers/potential-competitors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runId }),
          signal: controller.signal,
        });
        const payload: unknown = await response.json();
        if (cancelled || controller.signal.aborted) return;
        if (!response.ok) {
          if (isPotentialCompetitorsPaymentFailure(response.status, payload)) {
            setState({ status: "hidden", forRunId: runId });
            return;
          }
          setState({
            status: "error",
            message: readErrorMessage(payload),
            forRunId: runId,
          });
          return;
        }
        const names = readNamesPayload(payload);
        if (!names) {
          setState({
            status: "error",
            message: "Could not read potential competitors.",
            forRunId: runId,
          });
          return;
        }
        const next: PotentialCompetitorsCache = { names, knownKey };
        onSavedRef.current(runId, next);
        if (cancelled) return;
        setState({ status: "ok", names, forRunId: runId });
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;
        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Could not load potential competitors.",
          forRunId: runId,
        });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [runId, knownKey]);

  const belongsToThisModal =
    (state.status === "ok" ||
      state.status === "error" ||
      state.status === "hidden") &&
    state.forRunId === runId;
  if (belongsToThisModal && state.status === "hidden") return null;

  const showLoading = state.status === "loading" || !belongsToThisModal;
  const showError = belongsToThisModal && state.status === "error";
  const showEmpty =
    belongsToThisModal && state.status === "ok" && state.names.length === 0;
  const showList =
    belongsToThisModal && state.status === "ok" && state.names.length > 0;

  return (
    <div className={vis.rankOther}>
      <p className={vis.rankOtherTitle}>Other potential competitors</p>
      <p className={vis.rankOtherHint}>
        Other products or companies named in this answer that are not in your
        competitor settings yet.
      </p>
      <div className={vis.rankOtherBody}>
        {showLoading ? (
          <div className={vis.rankOtherLoading}>
            <span className={vis.spinner} aria-hidden />
            <span>Looking for other names…</span>
          </div>
        ) : null}
        {showError ? <p className={styles.error}>{state.message}</p> : null}
        {showEmpty ? <p className={vis.rankOtherEmpty}>None found.</p> : null}
        {showList && state.status === "ok" ? (
          <ul className={vis.rankOtherList}>
            {state.names.map((name) => (
              <li key={`${runId}-other-${name}`} className={vis.rankOtherChip}>
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function isPotentialCompetitorsPaymentFailure(
  status: number,
  payload: unknown,
): boolean {
  if (status === 402) return true;
  if (typeof payload !== "object" || payload === null) return false;
  const record = payload as Record<string, unknown>;
  if (record.code === "payment_required") return true;
  return (
    typeof record.error === "string" && isQuotaOrBillingMessage(record.error)
  );
}

function readNamesPayload(payload: unknown): string[] | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("names" in payload)) return null;
  const names = payload.names;
  if (!Array.isArray(names) || names.some((item) => typeof item !== "string")) {
    return null;
  }
  return names;
}

function readErrorMessage(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) {
    return "Could not load potential competitors.";
  }
  if (
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error.trim()
  ) {
    return payload.error;
  }
  return "Could not load potential competitors.";
}

function MentionBadge({ name, present }: { name: string; present: boolean }) {
  return (
    <span className={present ? vis.mentionOn : vis.mentionOff}>{name}</span>
  );
}

function runInSample(
  run: Run,
  sample: SamplePoint,
  samples: SamplePoint[],
): boolean {
  if (run.sampleId) return run.sampleId === sample.sampleId;
  if (!sample.sampleId.startsWith("legacy-")) return false;
  const index = samples.findIndex((item) => item.sampleId === sample.sampleId);
  const next = samples[index + 1];
  const at = Date.parse(run.createdAt);
  const start = Date.parse(sample.startedAt);
  const end = next ? Date.parse(next.startedAt) : Number.POSITIVE_INFINITY;
  return at >= start && at < end;
}
