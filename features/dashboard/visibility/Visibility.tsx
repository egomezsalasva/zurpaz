"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { useCredits } from "@/app/shell/credits-provider";
import { AnswersPanel } from "@/features/dashboard/visibility/answers/AnswersPanel";
import { RunChart } from "@/features/dashboard/visibility/chart/RunChart";
import { VisibilityGauge } from "@/features/dashboard/visibility/gauge/VisibilityGauge";
import { FilterIcon } from "@/features/dashboard/visibility/icons/FilterIcon";
import { PdfIcon } from "@/features/dashboard/visibility/icons/PdfIcon";
import { PdfModal } from "@/features/dashboard/visibility/pdf/PdfModal";
import {
  DEFAULT_PDF_OPTIONS,
  downloadVisibilityPdf,
  type PdfExportOptions,
} from "@/features/dashboard/visibility/pdf/visibility-pdf";
import {
  remainingJobsForSample,
  sampleAttemptsComplete,
} from "@/features/dashboard/visibility/sample/run-sample";
import vis from "@/features/dashboard/visibility/visibility.module.css";
import { ActionRequirementsGuide } from "@/features/shared/ActionRequirementsGuide";
import { DisabledActionTip } from "@/features/shared/DisabledActionTip";
import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import { FilterModal } from "@/features/shared/runs-filter/FilterModal";
import {
  DEFAULT_DAY_FILTER,
  DEFAULT_SAMPLE_FILTER,
  filterLabel,
  filterRuns,
  type RunsFilter,
  sampleDateRangeOf,
} from "@/features/shared/runs-filter/runs-filter";
import { ScheduleModal } from "@/features/shared/schedule/ScheduleModal";
import {
  canAffordSample,
  estimateSampleChargeUsd,
  type ScheduleCadence,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";
import {
  type BrandSettings,
  brandAliases,
  hasBrandIdentity,
} from "@/lib/brand/brand-fields";
import { formatCredit } from "@/lib/cost";
import type { Credits } from "@/lib/credits/credit-fields";
import { answerMentionsAlias } from "@/lib/mentions";
import { ENGINE_LOGOS } from "@/lib/models";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  ENGINES,
  type Engine,
  engineLabel,
  isRun,
  type Run,
} from "@/lib/runs/run-fields";
import {
  type EngineSample,
  formatShare,
  type SamplePoint,
  samplesOf,
  shareOf,
} from "@/lib/visibility/visibility";
import { isScheduleCadence } from "@/lib/visibility/visibility-autorun";

const EMPTY_ENGINE_SAMPLE: EngineSample = {
  calls: 0,
  mentioned: 0,
  total: 0,
  costUsd: null,
  costEstimated: false,
  model: "",
};

function engineSwatchClass(engine: Engine, classes: typeof styles): string {
  if (engine === "chatgpt") return classes.chatgptSwatch;
  if (engine === "perplexity") return classes.perplexitySwatch;
  return classes.geminiSwatch;
}

export function Visibility({
  prompts,
  initialRuns,
  brand,
}: {
  prompts: Prompt[];
  initialRuns: Run[];
  brand: BrandSettings;
}) {
  const [runs, setRuns] = useState(initialRuns);
  // Soft nav / org switch can reuse this client tree; never keep another
  // workspace's runs after the server sends a fresh initialRuns.
  const [runsFromServer, setRunsFromServer] = useState(initialRuns);
  if (initialRuns !== runsFromServer) {
    setRunsFromServer(initialRuns);
    setRuns(initialRuns);
  }
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [fetchPromptText, setFetchPromptText] = useState("");
  const [fetchEngines, setFetchEngines] = useState<
    Partial<Record<Engine, "pending" | "ok" | "failed">>
  >({});
  const [runStartedAt, setRunStartedAt] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [answerEngine, setAnswerEngine] = useState<Engine>("chatgpt");
  const [chosenSampleId, setChosenSampleId] = useState<string | null>(null);
  const [focusEngines, setFocusEngines] = useState<Engine[]>([]);
  const [offNames, setOffNames] = useState<string[]>([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleCadence>("daily");
  const [draftSchedule, setDraftSchedule] = useState<ScheduleCadence>("daily");
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<RunsFilter>({
    kind: "lastSamples",
    count: DEFAULT_SAMPLE_FILTER,
  });
  const [draftFilter, setDraftFilter] = useState<RunsFilter>({
    kind: "lastSamples",
    count: DEFAULT_SAMPLE_FILTER,
  });
  const [draftSampleCount, setDraftSampleCount] = useState(
    String(DEFAULT_SAMPLE_FILTER),
  );
  const [draftDayCount, setDraftDayCount] = useState(
    String(DEFAULT_DAY_FILTER),
  );
  const [pdfOpen, setPdfOpen] = useState(false);
  const [draftPdfOptions, setDraftPdfOptions] =
    useState<PdfExportOptions>(DEFAULT_PDF_OPTIONS);
  const { credits, setCredits } = useCredits();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/visibility/schedule");
        if (!response.ok) return;
        const data: unknown = await response.json();
        if (cancelled || typeof data !== "object" || data === null) return;
        const cadence = (data as { cadence?: unknown }).cadence;
        if (!isScheduleCadence(cadence)) return;
        setSchedule(cadence);
        setDraftSchedule(cadence);
      } catch {
        // Keep local default if schedule cannot be loaded.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = prompts.filter((prompt) => prompt.active);
  const aliases = brandAliases(brand);
  const hasBrand = hasBrandIdentity(brand);
  const hasActivePrompts = active.length > 0;
  const hasRuns = runs.length > 0;
  const canAffordRun = canAffordSample(credits.balanceUsd, active.length);
  const creditsBlocked = hasActivePrompts && !canAffordRun;
  const setupRequirements = [
    {
      label: "Set your company or product name",
      done: hasBrand,
      href: "/settings/brand",
    },
    {
      label: "Add active prompts",
      done: hasActivePrompts,
      href: "/prompts",
    },
  ];
  const runRequirements = [
    ...setupRequirements,
    {
      label: "Top up or deactivate some prompts",
      done: canAffordRun || !hasActivePrompts,
      href: "/prompts",
    },
  ];
  const chartRequirements = [
    ...setupRequirements,
    {
      label: "Click Run",
      done: hasRuns,
    },
  ];
  const setupBlocked = !hasBrand || !hasActivePrompts;
  const runBlocked = setupBlocked || creditsBlocked;
  const selectedNames = aliases.filter((name) => !offNames.includes(name));
  const pdfRequirements = [
    ...setupRequirements,
    {
      label: "Complete at least one run",
      done: hasRuns,
    },
  ];
  const pdfBlocked = pdfRequirements.some((requirement) => !requirement.done);
  const scopedRuns = filterRuns(
    runs.map((run) => ({
      ...run,
      mentioned:
        run.status === "ok" &&
        selectedNames.some((name) => answerMentionsAlias(run.answer, name)),
    })),
    filter,
  );
  const samples = samplesOf(scopedRuns);
  const sampleDateRange = sampleDateRangeOf(samples);
  const pendingSample: SamplePoint | null =
    running &&
    chosenSampleId &&
    !samples.some((sample) => sample.sampleId === chosenSampleId)
      ? {
          sampleId: chosenSampleId,
          startedAt: runStartedAt ?? new Date().toISOString(),
          chatgpt: EMPTY_ENGINE_SAMPLE,
          perplexity: EMPTY_ENGINE_SAMPLE,
          gemini: EMPTY_ENGINE_SAMPLE,
        }
      : null;
  const activeSample =
    samples.find((sample) => sample.sampleId === chosenSampleId) ??
    pendingSample ??
    samples[samples.length - 1] ??
    null;
  const overall = shareOf(scopedRuns);
  const newestFirst = [...scopedRuns].reverse();
  const remainingJobs = activeSample
    ? remainingJobsForSample(active, runs, activeSample.sampleId)
    : [];
  const sampleComplete = activeSample
    ? sampleAttemptsComplete(active, runs, activeSample.sampleId)
    : false;

  function toggleFocusEngine(engine: Engine) {
    setFocusEngines((current) =>
      current.includes(engine)
        ? current.filter((item) => item !== engine)
        : [...current, engine],
    );
  }

  function beginPromptFetch(
    label: string,
    promptText: string,
    engines: Engine[],
  ) {
    setProgress(label);
    setFetchPromptText(promptText);
    setFetchEngines(
      Object.fromEntries(
        engines.map((engine) => [engine, "pending"]),
      ) as Partial<Record<Engine, "pending" | "ok" | "failed">>,
    );
  }

  function clearPromptFetch() {
    setProgress("");
    setFetchPromptText("");
    setFetchEngines({});
  }

  function markEngineFetch(engine: Engine, status: "ok" | "failed") {
    setFetchEngines((current) => ({ ...current, [engine]: status }));
  }

  async function runSample() {
    if (running || setupBlocked) return;
    if (!canAffordSample(credits.balanceUsd, active.length)) {
      const needed = estimateSampleChargeUsd(active.length);
      setNote(
        `Not enough credit for a full sample (need ≈${formatCredit(needed)}, have ${formatCredit(credits.balanceUsd)}). Top up or deactivate some prompts.`,
      );
      return;
    }
    const sampleId = crypto.randomUUID();
    setChosenSampleId(sampleId);
    setRunStartedAt(new Date().toISOString());
    setRunning(true);
    setNote("");
    for (let index = 0; index < active.length; index += 1) {
      const prompt = active[index];
      beginPromptFetch(`Asking ${index + 1} of ${active.length}`, prompt.text, [
        ...ENGINES,
      ]);
      await Promise.all(
        ENGINES.map((engine) => askPrompt(prompt.id, engine, sampleId)),
      );
    }
    clearPromptFetch();
    setRunStartedAt(null);
    setRunning(false);
  }

  async function runRemaining() {
    if (running || !activeSample || remainingJobs.length === 0) return;
    const sampleId = activeSample.sampleId;
    setChosenSampleId(sampleId);
    setRunStartedAt(activeSample.startedAt);
    setRunning(true);
    setNote("");
    for (let index = 0; index < remainingJobs.length; index += 1) {
      const job = remainingJobs[index];
      beginPromptFetch(
        `Remaining ${index + 1} of ${remainingJobs.length}`,
        job.prompt.text,
        job.engines,
      );
      await Promise.all(
        job.engines.map((engine) => askPrompt(job.prompt.id, engine, sampleId)),
      );
    }
    clearPromptFetch();
    setRunStartedAt(null);
    setRunning(false);
  }

  async function askPrompt(
    promptId: string,
    engine: Engine,
    sampleId: string,
  ): Promise<Run | null> {
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId, engine, sampleId }),
      });
      const payload: unknown = await response.json();
      const credits = readCreditsPayload(payload);
      if (credits) setCredits(credits);
      if (isRun(payload)) {
        setRuns((current) => [...current, payload]);
        markEngineFetch(engine, payload.status === "failed" ? "failed" : "ok");
        return payload;
      }
      setNote(readError(payload));
      markEngineFetch(engine, "failed");
      return null;
    } catch {
      setNote(`${engineLabel(engine)} could not be reached.`);
      markEngineFetch(engine, "failed");
      return null;
    }
  }

  async function retryFailedRun(failed: Run): Promise<void> {
    if (failed.status !== "failed" || !failed.sampleId) {
      throw new Error("That run cannot be retried.");
    }
    const response = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        promptId: failed.promptId,
        engine: failed.engine,
        sampleId: failed.sampleId,
        replaceRunId: failed.id,
      }),
    });
    const payload: unknown = await response.json();
    const credits = readCreditsPayload(payload);
    if (credits) setCredits(credits);
    if (!response.ok || !isRun(payload)) {
      throw new Error(readError(payload));
    }
    setRuns((current) => [
      ...current.filter((run) => run.id !== failed.id),
      payload,
    ]);
  }

  const sampleNeededUsd = estimateSampleChargeUsd(active.length);

  return (
    <div className={styles.dashboard}>
      {creditsBlocked ? (
        <p className={vis.creditsBanner} role="status">
          Not enough credit for a full sample (need ≈
          {formatCredit(sampleNeededUsd)}, have{" "}
          {formatCredit(credits.balanceUsd)}). Top up or{" "}
          <Link href="/prompts" className={vis.creditsBannerLink}>
            deactivate some prompts
          </Link>
          .
        </p>
      ) : null}
      <div className={vis.gaugeColumn}>
        <section className={`${styles.card} ${vis.gaugePanel}`}>
          <div className={vis.metrics}>
            <div className={vis.metricPills}>
              <p className={vis.infoPill}>
                {active.length} active{" "}
                {active.length === 1 ? "prompt" : "prompts"}
              </p>
              <p className={vis.infoPill}>
                {filterLabel(filter, new Date(), sampleDateRange)}
              </p>
            </div>
            <VisibilityGauge share={overall} />
            <div className={vis.gaugeCaption}>
              {overall.total === 0
                ? "No answers yet."
                : aliases.length === 0
                  ? "No names to search."
                  : aliases.map((name) => (
                      <button
                        key={name}
                        type="button"
                        className={
                          selectedNames.includes(name)
                            ? `${vis.nameToggle} ${vis.mentionOn}`
                            : `${vis.nameToggle} ${vis.mentionOff}`
                        }
                        aria-pressed={selectedNames.includes(name)}
                        onClick={() =>
                          setOffNames((current) =>
                            current.includes(name)
                              ? current.filter((item) => item !== name)
                              : [...current, name],
                          )
                        }
                      >
                        {name}
                      </button>
                    ))}
            </div>
          </div>
        </section>
        <div className={styles.runControl}>
          <div className={styles.runRow}>
            <DisabledActionTip
              action="schedule runs"
              requirements={setupRequirements}
              active={setupBlocked}
              align="start"
            >
              <button
                type="button"
                className={styles.scheduleButton}
                onClick={() => {
                  setDraftSchedule(schedule);
                  setScheduleOpen(true);
                }}
                disabled={setupBlocked}
              >
                <RecurringIcon />
                Running {scheduleLabel(schedule)}
              </button>
            </DisabledActionTip>
            <DisabledActionTip
              action="run visibility"
              requirements={runRequirements}
              active={runBlocked}
            >
              <button
                type="button"
                className={styles.runButton}
                onClick={runSample}
                disabled={running || runBlocked}
                aria-busy={running}
              >
                {running ? (
                  <>
                    <span
                      className={`${vis.spinner} ${vis.spinnerOnDark}`}
                      aria-hidden
                    />
                    {progress}
                  </>
                ) : (
                  "Run"
                )}
              </button>
            </DisabledActionTip>
            <button
              type="button"
              className={vis.filterButton}
              onClick={() => {
                setDraftFilter(filter);
                setDraftSampleCount(
                  filter.kind === "lastSamples"
                    ? String(filter.count)
                    : String(DEFAULT_SAMPLE_FILTER),
                );
                setDraftDayCount(
                  filter.kind === "lastDays" &&
                    filter.days !== 7 &&
                    filter.days !== 14 &&
                    filter.days !== 30
                    ? String(filter.days)
                    : String(DEFAULT_DAY_FILTER),
                );
                setFilterOpen(true);
              }}
              aria-label="Filter runs"
              title="Filter runs"
            >
              <FilterIcon />
            </button>
            <DisabledActionTip
              action="download a PDF"
              requirements={pdfRequirements}
              active={pdfBlocked}
            >
              <button
                type="button"
                className={vis.filterButton}
                onClick={() => {
                  setDraftPdfOptions(DEFAULT_PDF_OPTIONS);
                  setPdfOpen(true);
                }}
                disabled={pdfBlocked}
                aria-label="Download PDF"
                title={pdfBlocked ? undefined : "Download PDF"}
              >
                <PdfIcon />
              </button>
            </DisabledActionTip>
          </div>
          {note ? <p className={styles.error}>{note}</p> : null}
        </div>
      </div>

      {pdfOpen ? (
        <PdfModal
          filterSummary={filterLabel(filter)}
          draftOptions={draftPdfOptions}
          onDraftOptionsChange={setDraftPdfOptions}
          onClose={() => setPdfOpen(false)}
          onDownload={(options) => {
            const opened = downloadVisibilityPdf({
              brandName: aliases[0] ?? "Brand",
              filter,
              options,
              overall,
              scopedRuns,
              samples,
            });
            if (!opened) {
              setNote("Allow pop-ups to download the PDF.");
              return;
            }
            setPdfOpen(false);
          }}
        />
      ) : null}

      {filterOpen ? (
        <FilterModal
          draftFilter={draftFilter}
          draftSampleCount={draftSampleCount}
          draftDayCount={draftDayCount}
          onDraftFilterChange={setDraftFilter}
          onDraftSampleCountChange={setDraftSampleCount}
          onDraftDayCountChange={setDraftDayCount}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            setFilter(next);
            setFilterOpen(false);
          }}
        />
      ) : null}

      {scheduleOpen ? (
        <ScheduleModal
          activePromptCount={active.length}
          value={draftSchedule}
          onChange={setDraftSchedule}
          onClose={() => {
            if (scheduleSaving) return;
            setScheduleOpen(false);
          }}
          onSave={() => {
            void (async () => {
              if (scheduleSaving) return;
              setScheduleSaving(true);
              setNote("");
              try {
                const response = await fetch("/api/visibility/schedule", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ cadence: draftSchedule }),
                });
                const data: unknown = await response.json().catch(() => null);
                if (!response.ok) {
                  const message =
                    typeof data === "object" &&
                    data !== null &&
                    typeof (data as { error?: unknown }).error === "string"
                      ? (data as { error: string }).error
                      : "Could not save schedule.";
                  setNote(message);
                  return;
                }
                const cadence =
                  typeof data === "object" && data !== null
                    ? (data as { cadence?: unknown }).cadence
                    : null;
                const next = isScheduleCadence(cadence)
                  ? cadence
                  : draftSchedule;
                setSchedule(next);
                setDraftSchedule(next);
                setScheduleOpen(false);
              } catch {
                setNote("Could not save schedule.");
              } finally {
                setScheduleSaving(false);
              }
            })();
          }}
        />
      ) : null}

      <section className={styles.card}>
        <div className={vis.chartHead}>
          <p className={vis.infoPill}>
            {filterLabel(filter, new Date(), sampleDateRange)}
          </p>
        </div>
        <div className={styles.legend}>
          {ENGINES.map((engine) => (
            <button
              key={engine}
              type="button"
              className={
                focusEngines.includes(engine)
                  ? `${styles.legendItem} ${styles.legendItemActive}`
                  : styles.legendItem
              }
              onClick={() => toggleFocusEngine(engine)}
            >
              <span className={engineSwatchClass(engine, styles)} />
              <img
                src={ENGINE_LOGOS[engine]}
                alt=""
                width={14}
                height={14}
                className={styles.engineLogo}
              />
              {engineLabel(engine)} {formatShare(shareOf(scopedRuns, engine))}
            </button>
          ))}
        </div>
        {running ? (
          <div className={vis.chartEmptyCard} role="status" aria-live="polite">
            <span
              className={`${vis.spinner} ${vis.spinnerLarge}`}
              aria-hidden
            />
            <span className={vis.chartLoadingLabel}>
              {progress || "Running…"}
            </span>
          </div>
        ) : runs.length > 0 ? (
          <RunChart
            runs={scopedRuns}
            activeSampleId={activeSample?.sampleId ?? ""}
            focusEngines={focusEngines}
            onSelectSample={setChosenSampleId}
          />
        ) : (
          <div className={vis.chartEmptyCard}>
            <ActionRequirementsGuide
              action="see the chart"
              requirements={chartRequirements}
              tone="onLight"
            />
          </div>
        )}
      </section>

      {activeSample ? (
        <AnswersPanel
          brandNames={aliases}
          brandDomains={brand.domains}
          competitors={brand.competitors}
          runs={runs}
          samples={samples}
          activeSample={activeSample}
          answerEngine={answerEngine}
          onAnswerEngineChange={setAnswerEngine}
          newestFirst={newestFirst}
          remainingJobsCount={remainingJobs.length}
          sampleComplete={sampleComplete}
          running={running}
          progress={progress}
          fetchPromptText={fetchPromptText}
          fetchEngines={fetchEngines}
          onRunRemaining={runRemaining}
          onRetryFailedRun={retryFailedRun}
          onPotentialCompetitorsSaved={(runId, cache) => {
            setRuns((current) =>
              current.map((run) =>
                run.id === runId
                  ? { ...run, potentialCompetitors: cache }
                  : run,
              ),
            );
          }}
        />
      ) : null}
    </div>
  );
}

function readCreditsPayload(payload: unknown): Credits | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("credits" in payload)) return null;
  const credits = payload.credits;
  if (typeof credits !== "object" || credits === null) return null;
  const record = credits as Record<string, unknown>;
  if (
    typeof record.balanceUsd !== "number" ||
    !Number.isFinite(record.balanceUsd) ||
    typeof record.startingBalanceUsd !== "number" ||
    !Number.isFinite(record.startingBalanceUsd)
  ) {
    return null;
  }
  return {
    balanceUsd: record.balanceUsd,
    startingBalanceUsd: record.startingBalanceUsd,
  };
}

function readError(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error
  ) {
    return payload.error;
  }
  return "The request failed.";
}
