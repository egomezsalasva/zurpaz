"use client";

import { useState } from "react";
import { useCredits } from "@/app/credits-provider";
import { AnswerMarkdown } from "@/features/visibility/answer-markdown";
import type { BrandSettings } from "@/lib/brand-fields";
import type { Credits } from "@/lib/credit-fields";
import { formatCost } from "@/lib/cost";
import { answerMentionsAlias, sourceMatchesDomain } from "@/lib/mentions";
import { ENGINE_LOGOS } from "@/lib/models";
import type { Prompt } from "@/lib/prompt-fields";
import {
  ENGINES,
  type Engine,
  engineLabel,
  isRun,
  type Run,
} from "@/lib/run-fields";
import {
  type EngineShare,
  formatShare,
  type SamplePoint,
  samplesOf,
  shareOf,
} from "@/lib/visibility";
import {
  clockLabel,
  dateLabel,
  timeLabel,
} from "@/features/shared/dates/date-format";
import {
  type ScheduleCadence,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";
import { Modal } from "@/features/shared/modal/modal";
import {
  RecurringIcon,
  ScheduleModal,
} from "@/features/shared/schedule/schedule-modal";
import { RunChart } from "@/features/visibility/run-chart";
import {
  sampleCost,
  sampleCostEstimated,
} from "@/features/visibility/sample-cost";
import { VisibilityGauge } from "@/features/visibility/visibility-gauge";
import styles from "@/app/page.module.css";
import shared from "@/features/shared/shared.module.css";
import vis from "@/features/visibility/visibility.module.css";

type VisibilityFilter =
  | { kind: "lastSamples"; count: number }
  | { kind: "lastDays"; days: 5 | 7 | 30 };

const MAX_SAMPLE_FILTER = 30;
const DEFAULT_SAMPLE_FILTER = 5;

const DATE_FILTER_OPTIONS: {
  days: 5 | 7 | 30;
  label: string;
  hint: string;
}[] = [
  { days: 5, label: "Last 5 days", hint: "Runs from the past 5 days" },
  { days: 7, label: "Last week", hint: "Runs from the past 7 days" },
  { days: 30, label: "Last month", hint: "Runs from the past 30 days" },
];

type PdfExportOptions = {
  overall: boolean;
  engines: boolean;
  trend: boolean;
};

const DEFAULT_PDF_OPTIONS: PdfExportOptions = {
  overall: true,
  engines: true,
  trend: true,
};

const PDF_EXPORT_OPTIONS: {
  key: keyof PdfExportOptions;
  label: string;
  hint: string;
}[] = [
  {
    key: "overall",
    label: "Overall visibility",
    hint: "Share of voice for the current filter",
  },
  {
    key: "engines",
    label: "Engine breakdown",
    hint: "ChatGPT, Perplexity, and Gemini scores",
  },
  {
    key: "trend",
    label: "Visibility trend",
    hint: "Sample-by-sample history",
  },
];

function filterLabel(filter: VisibilityFilter): string {
  if (filter.kind === "lastSamples") {
    return filter.count === 1 ? "Last 1 run" : `Last ${filter.count} runs`;
  }
  const option = DATE_FILTER_OPTIONS.find((item) => item.days === filter.days);
  return option?.label ?? `Last ${filter.days} days`;
}

function engineSwatchClass(engine: Engine, classes: typeof styles): string {
  if (engine === "chatgpt") return classes.chatgptSwatch;
  if (engine === "perplexity") return classes.perplexitySwatch;
  return classes.geminiSwatch;
}

function remainingJobsForSample(
  activePrompts: Prompt[],
  runs: Run[],
  sampleId: string,
): { prompt: Prompt; engines: Engine[] }[] {
  const ok = new Set(
    runs
      .filter(
        (run) =>
          run.sampleId === sampleId &&
          run.status === "ok" &&
          activePrompts.some((prompt) => prompt.id === run.promptId),
      )
      .map((run) => `${run.promptId}:${run.engine}`),
  );
  const jobs: { prompt: Prompt; engines: Engine[] }[] = [];
  for (const prompt of activePrompts) {
    const engines = ENGINES.filter(
      (engine) => !ok.has(`${prompt.id}:${engine}`),
    );
    if (engines.length > 0) jobs.push({ prompt, engines: [...engines] });
  }
  return jobs;
}

function sampleAttemptsComplete(
  activePrompts: Prompt[],
  runs: Run[],
  sampleId: string,
): boolean {
  if (activePrompts.length === 0) return false;
  const attempted = new Set(
    runs
      .filter((run) => run.sampleId === sampleId)
      .map((run) => `${run.promptId}:${run.engine}`),
  );
  return activePrompts.every((prompt) =>
    ENGINES.every((engine) => attempted.has(`${prompt.id}:${engine}`)),
  );
}

function FilterIcon() {
  return (
    <svg
      className={shared.iconInline}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        d="M2 3.5h12M4 8h8M6 12.5h4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg
      className={shared.iconInline}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        d="M4 1.5h5.5L12.5 4.5V14a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2A.5.5 0 0 1 4 1.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 1.5V4.5H12.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M5.5 8.5h5M5.5 11h3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function downloadVisibilityPdf({
  brandName,
  filter,
  options,
  overall,
  scopedRuns,
  samples,
}: {
  brandName: string;
  filter: VisibilityFilter;
  options: PdfExportOptions;
  overall: EngineShare;
  scopedRuns: Run[];
  samples: SamplePoint[];
}) {
  const sections: string[] = [];

  if (options.overall) {
    sections.push(`
      <section>
        <h2>Overall visibility</h2>
        <p class="score">${escapeHtml(formatShare(overall))}</p>
        <p>${overall.mentioned} of ${overall.total} answers mentioned the brand.</p>
      </section>
    `);
  }

  if (options.engines) {
    sections.push(`
      <section>
        <h2>Engine breakdown</h2>
        <ul>
          ${ENGINES.map((engine) => {
            const share = shareOf(scopedRuns, engine);
            return `<li><strong>${escapeHtml(engineLabel(engine))}</strong> — ${escapeHtml(formatShare(share))} (${share.mentioned}/${share.total})</li>`;
          }).join("")}
        </ul>
      </section>
    `);
  }

  if (options.trend) {
    sections.push(`
      <section>
        <h2>Visibility trend</h2>
        ${
          samples.length === 0
            ? "<p>No samples in this filter.</p>"
            : `<table>
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th>Overall</th>
                    ${ENGINES.map((engine) => `<th>${escapeHtml(engineLabel(engine))}</th>`).join("")}
                  </tr>
                </thead>
                <tbody>
                  ${samples
                    .map((sample) => {
                      const sampleRuns = scopedRuns.filter(
                        (run) => run.sampleId === sample.sampleId,
                      );
                      return `<tr>
                        <td>${escapeHtml(timeLabel.format(new Date(sample.startedAt)))} UTC</td>
                        <td>${escapeHtml(formatShare(shareOf(sampleRuns)))}</td>
                        ${ENGINES.map((engine) => {
                          const point = sample[engine];
                          return `<td>${escapeHtml(formatShare(point))}</td>`;
                        }).join("")}
                      </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>`
        }
      </section>
    `);
  }

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(brandName)} visibility</title>
    <style>
      body { font-family: Georgia, "Times New Roman", serif; color: #111; margin: 32px; line-height: 1.45; }
      h1 { font-size: 28px; margin: 0 0 8px; }
      h2 { font-size: 18px; margin: 28px 0 10px; }
      h3 { font-size: 14px; margin: 18px 0 6px; }
      p, li { font-size: 13px; }
      .meta, .sub { color: #555; font-size: 12px; margin: 0 0 18px; }
      .score { font-size: 36px; font-weight: 700; margin: 0 0 8px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border-bottom: 1px solid #ddd; text-align: left; padding: 8px 6px; }
      pre { white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; background: #f6f6f6; padding: 10px; border-radius: 6px; }
      article { break-inside: avoid; margin-bottom: 16px; }
      @media print { body { margin: 0; } }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(brandName)} visibility</h1>
    <p class="sub">Filter: ${escapeHtml(filterLabel(filter))} · Generated ${escapeHtml(timeLabel.format(new Date()))} UTC</p>
    ${sections.join("")}
  </body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}

function clampSampleCount(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SAMPLE_FILTER;
  return Math.min(MAX_SAMPLE_FILTER, Math.max(1, Math.round(value)));
}

function filterRuns(runs: Run[], filter: VisibilityFilter): Run[] {
  if (filter.kind === "lastSamples") {
    const sampleIds = samplesOf(runs)
      .slice(-filter.count)
      .map((sample) => sample.sampleId);
    const allowed = new Set(sampleIds);
    return runs.filter(
      (run) => run.sampleId !== null && allowed.has(run.sampleId),
    );
  }
  const cutoff = Date.now() - filter.days * 24 * 60 * 60 * 1000;
  return runs.filter((run) => Date.parse(run.createdAt) >= cutoff);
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
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const [answerEngine, setAnswerEngine] = useState<Engine>("chatgpt");
  const [chosenSampleId, setChosenSampleId] = useState<string | null>(null);
  const [focusEngines, setFocusEngines] = useState<Engine[]>([]);
  const [offNames, setOffNames] = useState<string[]>([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleCadence>("daily");
  const [draftSchedule, setDraftSchedule] = useState<ScheduleCadence>("daily");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<VisibilityFilter>({
    kind: "lastSamples",
    count: DEFAULT_SAMPLE_FILTER,
  });
  const [draftFilter, setDraftFilter] = useState<VisibilityFilter>({
    kind: "lastSamples",
    count: DEFAULT_SAMPLE_FILTER,
  });
  const [draftSampleCount, setDraftSampleCount] = useState(
    String(DEFAULT_SAMPLE_FILTER),
  );
  const [pdfOpen, setPdfOpen] = useState(false);
  const [draftPdfOptions, setDraftPdfOptions] =
    useState<PdfExportOptions>(DEFAULT_PDF_OPTIONS);
  const { setCredits } = useCredits();
  const active = prompts.filter((prompt) => prompt.active);
  const selectedNames = brand.names.filter((name) => !offNames.includes(name));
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
  const activeSample =
    samples.find((sample) => sample.sampleId === chosenSampleId) ??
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

  async function runSample() {
    if (running || active.length === 0) return;
    const sampleId = crypto.randomUUID();
    setChosenSampleId(sampleId);
    setRunning(true);
    setNote("");
    for (let index = 0; index < active.length; index += 1) {
      const prompt = active[index];
      setProgress(`Asking ${index + 1} of ${active.length}`);
      const pair = await Promise.all([
        askPrompt(prompt.id, "chatgpt", sampleId),
        askPrompt(prompt.id, "perplexity", sampleId),
        askPrompt(prompt.id, "gemini", sampleId),
      ]);
      const saved = pair.filter((run) => run !== null);
      if (saved.length > 0) {
        setRuns((current) => [...current, ...saved]);
      }
    }
    setProgress("");
    setRunning(false);
  }

  async function runRemaining() {
    if (running || !activeSample || remainingJobs.length === 0) return;
    const sampleId = activeSample.sampleId;
    setChosenSampleId(sampleId);
    setRunning(true);
    setNote("");
    for (let index = 0; index < remainingJobs.length; index += 1) {
      const job = remainingJobs[index];
      setProgress(`Remaining ${index + 1} of ${remainingJobs.length}`);
      const pair = await Promise.all(
        job.engines.map((engine) => askPrompt(job.prompt.id, engine, sampleId)),
      );
      const saved = pair.filter((run) => run !== null);
      if (saved.length > 0) {
        setRuns((current) => [...current, ...saved]);
      }
    }
    setProgress("");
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
      if (isRun(payload)) return payload;
      setNote(readError(payload));
      return null;
    } catch {
      setNote(`${engineLabel(engine)} could not be reached.`);
      return null;
    }
  }

  return (
    <div className={styles.dashboard}>
      <div className={vis.gaugeColumn}>
        <section className={`${styles.card} ${vis.gaugePanel}`}>
          <div className={vis.metrics}>
            <div className={vis.metricPills}>
              <p className={vis.infoPill}>
                {active.length} active{" "}
                {active.length === 1 ? "prompt" : "prompts"}
              </p>
              <p className={vis.infoPill}>{filterLabel(filter)}</p>
            </div>
            <VisibilityGauge share={overall} />
            <div className={vis.gaugeCaption}>
              {overall.total === 0
                ? "No answers yet."
                : brand.names.length === 0
                  ? "No names to search."
                  : brand.names.map((name) => (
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
              onClick={runSample}
              disabled={running || active.length === 0}
              aria-busy={running}
            >
              {running ? progress : "Run"}
            </button>
            <button
              type="button"
              className={styles.filterButton}
              onClick={() => {
                setDraftFilter(filter);
                setDraftSampleCount(
                  filter.kind === "lastSamples"
                    ? String(filter.count)
                    : String(DEFAULT_SAMPLE_FILTER),
                );
                setFilterOpen(true);
              }}
              aria-label="Filter runs"
              title="Filter runs"
            >
              <FilterIcon />
            </button>
            <button
              type="button"
              className={styles.filterButton}
              onClick={() => {
                setDraftPdfOptions(DEFAULT_PDF_OPTIONS);
                setPdfOpen(true);
              }}
              aria-label="Download PDF"
              title="Download PDF"
            >
              <PdfIcon />
            </button>
          </div>
          {note ? <p className={styles.error}>{note}</p> : null}
        </div>
      </div>

      {pdfOpen ? (
        <Modal
          title="Download PDF"
          titleId="visibility-pdf-title"
          copy={
            <>
              Choose what to include. The report uses your current filter (
              {filterLabel(filter)}).
            </>
          }
          onClose={() => setPdfOpen(false)}
          actions={
            <>
              <button
                type="button"
                className={shared.modalSecondary}
                onClick={() => setPdfOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={shared.modalPrimary}
                disabled={
                  !draftPdfOptions.overall &&
                  !draftPdfOptions.engines &&
                  !draftPdfOptions.trend
                }
                onClick={() => {
                  const opened = downloadVisibilityPdf({
                    brandName: brand.names[0] ?? "Brand",
                    filter,
                    options: draftPdfOptions,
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
              >
                Download PDF
              </button>
            </>
          }
        >
          <div
            className={shared.optionList}
            role="group"
            aria-label="PDF sections"
          >
            {PDF_EXPORT_OPTIONS.map((option) => {
              const checked = draftPdfOptions[option.key];
              return (
                <label
                  key={option.key}
                  className={
                    checked
                      ? `${shared.optionRow} ${shared.optionRowActive}`
                      : shared.optionRow
                  }
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setDraftPdfOptions((current) => ({
                        ...current,
                        [option.key]: !current[option.key],
                      }))
                    }
                  />
                  <span className={shared.optionRowLabel}>{option.label}</span>
                  <span className={shared.optionRowHint}>{option.hint}</span>
                </label>
              );
            })}
          </div>
        </Modal>
      ) : null}

      {filterOpen ? (
        <Modal
          title="Filter runs"
          titleId="visibility-filter-title"
          copy="Limit the chart and answers to recent samples or a time window."
          onClose={() => setFilterOpen(false)}
          actions={
            <>
              <button
                type="button"
                className={shared.modalSecondary}
                onClick={() => setFilterOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={shared.modalPrimary}
                onClick={() => {
                  const next =
                    draftFilter.kind === "lastSamples"
                      ? {
                          kind: "lastSamples" as const,
                          count: clampSampleCount(Number(draftSampleCount)),
                        }
                      : draftFilter;
                  setFilter(next);
                  setFilterOpen(false);
                }}
              >
                Apply
              </button>
            </>
          }
        >
          <div
            className={shared.optionList}
            role="radiogroup"
            aria-label="Run filter"
          >
            <label
              className={
                draftFilter.kind === "lastSamples"
                  ? `${shared.optionRow} ${shared.optionRowActive}`
                  : shared.optionRow
              }
            >
              <input
                type="radio"
                name="visibility-run-filter"
                checked={draftFilter.kind === "lastSamples"}
                onChange={() =>
                  setDraftFilter({
                    kind: "lastSamples",
                    count: clampSampleCount(Number(draftSampleCount)),
                  })
                }
              />
              <span className={shared.optionRowLabel}>Last runs</span>
              <span className={styles.filterCountRow}>
                <input
                  type="number"
                  min={1}
                  max={MAX_SAMPLE_FILTER}
                  className={styles.filterCountInput}
                  value={draftSampleCount}
                  onClick={(event) => event.stopPropagation()}
                  onFocus={() =>
                    setDraftFilter({
                      kind: "lastSamples",
                      count: clampSampleCount(Number(draftSampleCount)),
                    })
                  }
                  onChange={(event) => {
                    setDraftSampleCount(event.target.value);
                    setDraftFilter({
                      kind: "lastSamples",
                      count: clampSampleCount(Number(event.target.value)),
                    });
                  }}
                />
                {Number(draftSampleCount) > MAX_SAMPLE_FILTER ? (
                  <span className={shared.optionRowHint}>
                    Max {MAX_SAMPLE_FILTER}
                  </span>
                ) : null}
              </span>
            </label>
            {DATE_FILTER_OPTIONS.map((option) => {
              const checked =
                draftFilter.kind === "lastDays" &&
                draftFilter.days === option.days;
              return (
                <label
                  key={option.days}
                  className={
                    checked
                      ? `${shared.optionRow} ${shared.optionRowActive}`
                      : shared.optionRow
                  }
                >
                  <input
                    type="radio"
                    name="visibility-run-filter"
                    checked={checked}
                    onChange={() =>
                      setDraftFilter({
                        kind: "lastDays",
                        days: option.days,
                      })
                    }
                  />
                  <span className={shared.optionRowLabel}>{option.label}</span>
                  <span className={shared.optionRowHint}>{option.hint}</span>
                </label>
              );
            })}
          </div>
        </Modal>
      ) : null}

      {scheduleOpen ? (
        <ScheduleModal
          copy="Choose how often active prompts should run."
          value={draftSchedule}
          onChange={setDraftSchedule}
          onClose={() => setScheduleOpen(false)}
          onSave={() => {
            setSchedule(draftSchedule);
            setScheduleOpen(false);
          }}
        />
      ) : null}

      <section className={styles.card}>
        <div className={vis.chartHead}>
          <p className={vis.infoPill}>{filterLabel(filter)}</p>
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
        {runs.length > 0 ? (
          <RunChart
            runs={scopedRuns}
            activeSampleId={activeSample?.sampleId ?? ""}
            focusEngines={focusEngines}
            onSelectSample={setChosenSampleId}
          />
        ) : (
          <p className={styles.summary}>Run prompts to see the chart.</p>
        )}
      </section>

      {activeSample ? (
        <section className={`${styles.card} ${styles.answersCard}`}>
          <div className={styles.answers}>
            <div className={styles.answersHead}>
              <div className={styles.answersHeadMain}>
                <h2>Answers</h2>
                <p className={styles.activeRun}>
                  <span>
                    {dateLabel.format(new Date(activeSample.startedAt))}
                  </span>
                  <span>
                    {clockLabel.format(new Date(activeSample.startedAt))} UTC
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
              {remainingJobs.length > 0 ? (
                <button
                  type="button"
                  className={styles.runRemainingButton}
                  onClick={runRemaining}
                  disabled={running}
                  aria-busy={running}
                >
                  {running && progress.startsWith("Remaining")
                    ? progress
                    : `Run remaining (${remainingJobs.length})`}
                </button>
              ) : null}
            </div>
            <div
              className={`${styles.tabList} ${styles.answerTabs}`}
              role="tablist"
              aria-label="Answers by engine"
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
                      hasErrors
                        ? `${engineLabel(engine)}, has errors`
                        : undefined
                    }
                    onClick={() => setAnswerEngine(engine)}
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
            </div>
            <div className={styles.runList}>
              {newestFirst.filter(
                (run) =>
                  run.engine === answerEngine &&
                  runInSample(run, activeSample, samples),
              ).length === 0 ? (
                <p className={styles.summary}>No answers yet.</p>
              ) : null}
              {newestFirst
                .filter(
                  (run) =>
                    run.engine === answerEngine &&
                    runInSample(run, activeSample, samples),
                )
                .map((run) => (
                  <article key={run.id} className={styles.run}>
                    <p className={styles.runMeta}>
                      <span>{engineLabel(run.engine)}</span>
                      <span>
                        {run.status === "failed"
                          ? "Failed"
                          : run.mentioned
                            ? "Mentioned"
                            : "Not mentioned"}
                      </span>
                      {run.status === "ok" && !run.searched ? (
                        <span>No web search</span>
                      ) : null}
                      <time dateTime={run.createdAt}>
                        {timeLabel.format(new Date(run.createdAt))} UTC
                      </time>
                    </p>
                    <p className={styles.promptText}>{run.promptText}</p>
                    {run.status === "failed" ? (
                      <p className={styles.error}>{run.error}</p>
                    ) : (
                      <details className={styles.answerBlock}>
                        <summary className={styles.answerToggle}>
                          Answer
                          {run.citations.length > 0
                            ? ` and ${run.citations.length} ${run.citations.length === 1 ? "source" : "sources"}`
                            : ""}
                        </summary>
                        <AnswerMarkdown text={run.answer} />
                        {run.citations.length > 0 ? (
                          <ul className={styles.citations}>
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
                      <div className={styles.mentionGroups}>
                        <div className={styles.mentionBadges}>
                          {brand.names.map((name) => (
                            <MentionBadge
                              key={name}
                              name={name}
                              present={answerMentionsAlias(run.answer, name)}
                            />
                          ))}
                        </div>
                        {brand.domains.length > 0 ? (
                          <div className={styles.mentionBadges}>
                            {brand.domains.map((domain) => (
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
                ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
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
