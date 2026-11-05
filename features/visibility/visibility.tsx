"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useCredits } from "@/app/credits-provider";
import { AnswerMarkdown } from "@/features/visibility/answer-markdown";
import type { BrandSettings } from "@/lib/brand-fields";
import type { Credits } from "@/lib/credit-fields";
import { formatCost, roundUsd } from "@/lib/cost";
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
  type EngineSample,
  type EngineShare,
  formatShare,
  type SamplePoint,
  samplesOf,
  shareOf,
} from "@/lib/visibility";
import styles from "@/app/page.module.css";

const GAUGE_TICKS = [0, 20, 40, 60, 80, 100] as const;

type ScheduleCadence = "daily" | "weekly" | "biweekly";

type VisibilityFilter =
  | { kind: "lastSamples"; count: number }
  | { kind: "lastDays"; days: 5 | 7 | 30 };

const MAX_SAMPLE_FILTER = 30;
const DEFAULT_SAMPLE_FILTER = 5;

const SCHEDULE_OPTIONS: {
  value: ScheduleCadence;
  label: string;
  hint: string;
}[] = [
  { value: "daily", label: "Daily", hint: "Once every day" },
  { value: "weekly", label: "Weekly", hint: "Once every week" },
  { value: "biweekly", label: "Biweekly", hint: "Once every two weeks" },
];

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

function scheduleLabel(cadence: ScheduleCadence): string {
  if (cadence === "weekly") return "Weekly";
  if (cadence === "biweekly") return "Biweekly";
  return "Daily";
}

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

function FilterIcon() {
  return (
    <svg
      className={styles.scheduleIcon}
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
      className={styles.scheduleIcon}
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

const timeLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  hourCycle: "h23",
});

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const clockLabel = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  hourCycle: "h23",
});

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

  useEffect(() => {
    if (!scheduleOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setScheduleOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scheduleOpen]);

  useEffect(() => {
    if (!filterOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setFilterOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filterOpen]);

  useEffect(() => {
    if (!pdfOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPdfOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pdfOpen]);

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
      <div className={styles.gaugeColumn}>
        <section className={styles.card}>
          <div className={styles.metrics}>
            <div className={styles.metricPills}>
              <p className={styles.infoPill}>
                {active.length} active{" "}
                {active.length === 1 ? "prompt" : "prompts"}
              </p>
              <p className={styles.infoPill}>{filterLabel(filter)}</p>
            </div>
            <VisibilityGauge share={overall} />
            <div className={styles.gaugeCaption}>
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
                            ? `${styles.nameToggle} ${styles.mentionOn}`
                            : `${styles.nameToggle} ${styles.mentionOff}`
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
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={() => setPdfOpen(false)}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="visibility-pdf-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id="visibility-pdf-title">Download PDF</h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                onClick={() => setPdfOpen(false)}
              >
                ×
              </button>
            </div>
            <p className={styles.modalCopy}>
              Choose what to include. The report uses your current filter (
              {filterLabel(filter)}).
            </p>
            <div
              className={styles.scheduleOptions}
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
                        ? `${styles.scheduleOption} ${styles.scheduleOptionActive}`
                        : styles.scheduleOption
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
                    <span className={styles.scheduleOptionLabel}>
                      {option.label}
                    </span>
                    <span className={styles.scheduleOptionHint}>
                      {option.hint}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
                onClick={() => setPdfOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.modalPrimary}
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
            </div>
          </div>
        </div>
      ) : null}

      {filterOpen ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="visibility-filter-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id="visibility-filter-title">Filter runs</h2>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                onClick={() => setFilterOpen(false)}
              >
                ×
              </button>
            </div>
            <p className={styles.modalCopy}>
              Limit the chart and answers to recent samples or a time window.
            </p>
            <div
              className={styles.scheduleOptions}
              role="radiogroup"
              aria-label="Run filter"
            >
              <label
                className={
                  draftFilter.kind === "lastSamples"
                    ? `${styles.scheduleOption} ${styles.scheduleOptionActive}`
                    : styles.scheduleOption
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
                <span className={styles.scheduleOptionLabel}>Last runs</span>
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
                    <span className={styles.scheduleOptionHint}>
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
                        ? `${styles.scheduleOption} ${styles.scheduleOptionActive}`
                        : styles.scheduleOption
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
                    <span className={styles.scheduleOptionLabel}>
                      {option.label}
                    </span>
                    <span className={styles.scheduleOptionHint}>
                      {option.hint}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
                onClick={() => setFilterOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.modalPrimary}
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
            </div>
          </div>
        </div>
      ) : null}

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
            aria-labelledby="schedule-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <h2 id="schedule-title">Run schedule</h2>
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
              Choose how often active prompts should run.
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
                    name="schedule"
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
                  setSchedule(draftSchedule);
                  setScheduleOpen(false);
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <section className={styles.card}>
        <div className={styles.chartHead}>
          <p className={styles.infoPill}>{filterLabel(filter)}</p>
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

function VisibilityGauge({ share }: { share: EngineShare }) {
  const pct = share.total === 0 ? null : (share.mentioned / share.total) * 100;
  const clamped = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const cx = 160;
  const cy = 158;
  const r = 112;
  const stroke = 18;
  const labelR = r + 28;
  const trackLen = Math.PI * r;
  const fillLen = (clamped / 100) * trackLen;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <div className={styles.gauge}>
      <svg
        className={styles.gaugeSvg}
        viewBox="0 0 320 186"
        role="img"
        aria-label={
          pct === null
            ? "Brand visibility unavailable"
            : `Brand visibility ${formatShare(share)}`
        }
      >
        <path
          className={styles.gaugeTrack}
          d={arc}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {clamped > 0 ? (
          <path
            className={styles.gaugeFill}
            d={arc}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${fillLen} ${trackLen}`}
          />
        ) : null}
        {GAUGE_TICKS.map((tick) => {
          const tickAngle = Math.PI * (1 - tick / 100);
          const x = cx + Math.cos(tickAngle) * labelR;
          const y = cy - Math.sin(tickAngle) * labelR;
          return (
            <text
              key={tick}
              className={styles.gaugeTick}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {tick}%
            </text>
          );
        })}
      </svg>
      <div className={styles.gaugeCenter}>
        <p className={styles.gaugeValue}>{formatShare(share)}</p>
      </div>
    </div>
  );
}

function MentionBadge({ name, present }: { name: string; present: boolean }) {
  return (
    <span className={present ? styles.mentionOn : styles.mentionOff}>
      {name}
    </span>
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

function RunChart({
  runs,
  activeSampleId,
  focusEngines,
  onSelectSample,
}: {
  runs: Run[];
  activeSampleId: string;
  focusEngines: Engine[];
  onSelectSample: (sampleId: string) => void;
}) {
  const samples = samplesOf(runs);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const scopedEngines = focusEngines.length > 0 ? focusEngines : [...ENGINES];
  const targetRange =
    focusEngines.length === 0
      ? { yMin: 0, yMax: 100 }
      : scaleRange(engineRateBounds(samples, scopedEngines));
  const rangeRef = useRef(targetRange);
  const [range, setRange] = useState(targetRange);

  function engineDimmed(engine: Engine): boolean {
    return focusEngines.length > 0 && !focusEngines.includes(engine);
  }
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => setChartWidth(wrap.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (
      tip?.engine &&
      focusEngines.length > 0 &&
      !focusEngines.includes(tip.engine)
    ) {
      setTip(null);
    }
  }, [focusEngines, tip]);

  useEffect(() => {
    let frame = 0;
    const animate = () => {
      const current = rangeRef.current;
      const next = {
        yMin: lerp(current.yMin, targetRange.yMin, 0.14),
        yMax: lerp(current.yMax, targetRange.yMax, 0.14),
      };
      const close =
        Math.abs(next.yMin - targetRange.yMin) < 0.05 &&
        Math.abs(next.yMax - targetRange.yMax) < 0.05;
      rangeRef.current = close ? targetRange : next;
      setRange(rangeRef.current);
      if (!close) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [targetRange.yMin, targetRange.yMax]);

  const width = 640;
  const height = 236;
  const scale = chartWidth > 0 ? chartWidth / width : 1;
  const sameRateStep = DOT_RADIUS * 2 - SAME_RATE_OVERLAP_PX / scale;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 60;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const { yMin, yMax } = range;
  const span = Math.max(yMax - yMin, 0.0001);
  const ticks = yTicks(yMin, yMax);
  const xCenter = (index: number) => padLeft + ((index + 1) * innerWidth) / 8;
  const yAt = (value: number) => padTop + ((yMax - value) / span) * innerHeight;
  const xAt = (sample: SamplePoint, index: number, engine: Engine) =>
    xCenter(index) + sameRateShift(sample, engine, sameRateStep);
  const runMarkY = padTop + innerHeight + 16;

  function showTip(
    event: MouseEvent<SVGElement>,
    sample: SamplePoint,
    engine: Engine | null,
  ) {
    const wrap = wrapRef.current?.getBoundingClientRect();
    const dot = event.currentTarget.getBoundingClientRect();
    if (!wrap) return;
    const left = dot.left + dot.width / 2 - wrap.left;
    const align =
      left < 110 ? "start" : left > wrap.width - 110 ? "end" : "center";
    setTip({
      sample,
      engine,
      left,
      top: dot.top - wrap.top,
      align,
    });
  }

  return (
    <div className={styles.chartWrap} ref={wrapRef}>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Each run. Hover a dot for that engine, or the square for the whole run."
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className={styles.gridLine}
              x1={padLeft}
              x2={width - padRight}
              y1={yAt(tick)}
              y2={yAt(tick)}
            />
            <text className={styles.axisLabel} x={0} y={yAt(tick) + 4}>
              {formatTick(tick)}
            </text>
          </g>
        ))}
        <text className={styles.axisLabel} x={0} y={runMarkY + 4}>
          runs
        </text>
        {samples.map((sample, index) => (
          <rect
            key={`${sample.sampleId}-mark`}
            className={
              sample.sampleId === activeSampleId
                ? `${styles.runMark} ${styles.runMarkActive}`
                : styles.runMark
            }
            x={xCenter(index) - 4}
            y={runMarkY - 4}
            width="8"
            height="8"
          />
        ))}
        <ChartLine
          className={styles.chatgptLine}
          d={enginePath(samples, "chatgpt", xAt, yAt)}
          opacity={engineDimmed("chatgpt") ? 0.18 : 1}
        />
        <ChartLine
          className={styles.perplexityLine}
          d={enginePath(samples, "perplexity", xAt, yAt)}
          opacity={engineDimmed("perplexity") ? 0.18 : 1}
        />
        <ChartLine
          className={styles.geminiLine}
          d={enginePath(samples, "gemini", xAt, yAt)}
          opacity={engineDimmed("gemini") ? 0.18 : 1}
        />
        {samples.flatMap((sample, index) =>
          ENGINES.filter((engine) => sample[engine].calls > 0).map((engine) => (
            <circle
              key={`${sample.sampleId}-${engine}`}
              className={dotClass(engine, sample[engine])}
              cx={xAt(sample, index, engine)}
              cy={yAt(dotHeight(sample[engine]))}
              r={DOT_RADIUS}
              opacity={engineDimmed(engine) ? 0.18 : 1}
            />
          )),
        )}
        {samples.length <= 8
          ? samples.map((sample, index) => (
              <text
                key={`${sample.sampleId}-label`}
                className={
                  sample.sampleId === activeSampleId
                    ? `${styles.axisLabel} ${styles.axisLabelActive}`
                    : styles.axisLabel
                }
                x={xCenter(index)}
                y={height - 22}
                textAnchor="middle"
              >
                <tspan x={xCenter(index)}>
                  {dateLabel.format(new Date(sample.startedAt))}
                </tspan>
                <tspan x={xCenter(index)} dy="12">
                  {clockLabel.format(new Date(sample.startedAt))}
                </tspan>
              </text>
            ))
          : null}
        {samples.map((sample, index) => (
          <g key={`${sample.sampleId}-mark-hit`}>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG run marks are the hover targets */}
            <rect
              className={styles.hit}
              aria-label={runTipText(sample)}
              x={xCenter(index) - 8}
              y={runMarkY - 8}
              width="16"
              height="16"
              onClick={() => onSelectSample(sample.sampleId)}
              onMouseEnter={(event) => showTip(event, sample, null)}
              onMouseLeave={() => setTip(null)}
            >
              <title>{runTipText(sample)}</title>
            </rect>
          </g>
        ))}
        {samples.flatMap((sample, index) =>
          ENGINES.filter((engine) => sample[engine].calls > 0).map((engine) => {
            if (engineDimmed(engine)) return null;
            return (
              <g key={`${sample.sampleId}-${engine}-hit`}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG chart dots are the hover targets */}
                <circle
                  className={styles.hit}
                  aria-label={tipText(sample, engine)}
                  cx={xAt(sample, index, engine)}
                  cy={yAt(dotHeight(sample[engine]))}
                  r={
                    enginesAtSameRate(sample, engine).length < 2
                      ? 12
                      : DOT_RADIUS
                  }
                  onMouseEnter={(event) => showTip(event, sample, engine)}
                  onMouseLeave={() => setTip(null)}
                >
                  <title>{tipText(sample, engine)}</title>
                </circle>
              </g>
            );
          }),
        )}
      </svg>
      {tip ? (
        <div
          className={`${styles.tip} ${tipAlignClass(tip.align)}`}
          style={{ left: tip.left, top: tip.top }}
          role="tooltip"
        >
          {tip.engine === null ? (
            <>
              <p>{timeLabel.format(new Date(tip.sample.startedAt))} UTC</p>
              <p>
                {formatCost(sampleCost(tip.sample), {
                  estimated: sampleCostEstimated(tip.sample),
                })}
              </p>
            </>
          ) : (
            <>
              <p>
                {engineLabel(tip.engine)}
                {tip.sample[tip.engine].model
                  ? ` · ${tip.sample[tip.engine].model}`
                  : ""}
              </p>
              <p>{rateText(tip.sample[tip.engine])}</p>
              <p>
                {formatCost(tip.sample[tip.engine].costUsd, {
                  estimated: tip.sample[tip.engine].costEstimated,
                })}
              </p>
              <p>{timeLabel.format(new Date(tip.sample.startedAt))} UTC</p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ChartLine({
  className,
  d,
  opacity = 1,
}: {
  className: string;
  d: string;
  opacity?: number;
}) {
  if (!d) return null;
  return <path className={className} d={d} opacity={opacity} />;
}

function enginePath(
  samples: SamplePoint[],
  engine: Engine,
  xAt: (sample: SamplePoint, index: number, engine: Engine) => number,
  yAt: (value: number) => number,
): string {
  let path = "";
  let drawing = false;
  samples.forEach((sample, index) => {
    const point = sample[engine];
    if (point.total === 0) return;
    path += `${drawing ? "L" : "M"}${xAt(sample, index, engine).toFixed(1)} ${yAt(dotHeight(point)).toFixed(1)}`;
    drawing = true;
  });
  return path;
}

const DOT_RADIUS = 4.5;
const SAME_RATE_OVERLAP_PX = 2;

function engineRateBounds(
  samples: SamplePoint[],
  engines: Engine[],
): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const sample of samples) {
    for (const engine of engines) {
      const point = sample[engine];
      if (point.calls === 0 || point.total === 0) continue;
      const value = dotHeight(point);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: 0, max: 100 };
  }
  return { min, max };
}

function scaleRange(bounds: { min: number; max: number }): {
  yMin: number;
  yMax: number;
} {
  if (bounds.max <= bounds.min) {
    const pad = Math.max(1, Math.abs(bounds.max) * 0.1);
    return {
      yMin: Math.max(0, bounds.min - pad),
      yMax: Math.min(100, bounds.max + pad),
    };
  }
  return { yMin: bounds.min, yMax: bounds.max };
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function yTicks(yMin: number, yMax: number): number[] {
  const steps = 4;
  return Array.from(
    { length: steps + 1 },
    (_, index) => yMin + ((yMax - yMin) * index) / steps,
  );
}

function formatTick(value: number): string {
  if (Math.abs(value) >= 10 || Math.abs(value) < 0.05) return value.toFixed(0);
  return value.toFixed(1).replace(/\.0$/, "");
}

function sameRateShift(
  sample: SamplePoint,
  engine: Engine,
  step: number,
): number {
  const same = enginesAtSameRate(sample, engine);
  if (same.length < 2) return 0;
  const slot = same.indexOf(engine);
  return (slot - (same.length - 1) / 2) * step;
}

function enginesAtSameRate(sample: SamplePoint, engine: Engine): Engine[] {
  const present = ENGINES.filter((item) => sample[item].calls > 0);
  const height = dotHeight(sample[engine]);
  return present.filter((item) => dotHeight(sample[item]) === height);
}

function dotHeight(point: EngineSample): number {
  if (point.total === 0) return 0;
  return (point.mentioned / point.total) * 100;
}

function dotClass(engine: Engine, point: EngineSample): string {
  const hollow = point.total === 0;
  if (engine === "chatgpt") {
    return hollow ? styles.chatgptRing : styles.chatgptDot;
  }
  if (engine === "perplexity") {
    return hollow ? styles.perplexityRing : styles.perplexityDot;
  }
  return hollow ? styles.geminiRing : styles.geminiDot;
}

function sampleCost(sample: SamplePoint): number | null {
  const points = ENGINES.map((engine) => sample[engine]).filter(
    (point) => point.calls > 0,
  );
  if (points.length === 0) return null;
  // Engines with only failed calls have null cost — treat as $0.
  // Engines with ok answers but missing cost still block the total.
  if (points.some((point) => point.total > 0 && point.costUsd === null)) {
    return null;
  }
  return roundUsd(points.reduce((sum, point) => sum + (point.costUsd ?? 0), 0));
}

function sampleCostEstimated(sample: SamplePoint): boolean {
  return ENGINES.some(
    (engine) => sample[engine].calls > 0 && sample[engine].costEstimated,
  );
}

function runTipText(sample: SamplePoint): string {
  const when = `${timeLabel.format(new Date(sample.startedAt))} UTC`;
  return `${when} · ${formatCost(sampleCost(sample), {
    estimated: sampleCostEstimated(sample),
  })}`;
}

function rateText(point: EngineSample): string {
  if (point.total === 0) return "No answers came back";
  return `${formatShare(point)} · ${point.mentioned} of ${point.total}`;
}

function tipText(sample: SamplePoint, engine: Engine): string {
  const point = sample[engine];
  const name = point.model
    ? `${engineLabel(engine)} · ${point.model}`
    : engineLabel(engine);
  return `${name} · ${rateText(point)} · ${formatCost(point.costUsd, {
    estimated: point.costEstimated,
  })} · ${timeLabel.format(new Date(sample.startedAt))} UTC`;
}

function tipAlignClass(align: Tip["align"]): string {
  if (align === "start") return styles.tipStart;
  if (align === "end") return styles.tipEnd;
  return styles.tipCenter;
}

type Tip = {
  sample: SamplePoint;
  engine: Engine | null;
  left: number;
  top: number;
  align: "start" | "center" | "end";
};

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
