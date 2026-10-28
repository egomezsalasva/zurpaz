"use client";

import { useState } from "react";
import type { Prompt } from "@/lib/prompt-fields";
import { type Engine, engineLabel, isRun, type Run } from "@/lib/run-fields";
import {
  failedCount,
  formatShare,
  shareOf,
  sharePercent,
  type WeekPoint,
  weeklyShares,
} from "@/lib/visibility";
import styles from "./page.module.css";

const timeLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  hourCycle: "h23",
});

export function Visibility({
  prompts,
  initialRuns,
}: {
  prompts: Prompt[];
  initialRuns: Run[];
}) {
  const [runs, setRuns] = useState(initialRuns);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const active = prompts.filter((prompt) => prompt.active);
  const overall = shareOf(runs);
  const weeks = weeklyShares(runs);
  const failed = failedCount(runs);
  const newestFirst = [...runs].reverse();

  async function runSample() {
    if (running || active.length === 0) return;
    setRunning(true);
    setNote("");
    for (let index = 0; index < active.length; index += 1) {
      const prompt = active[index];
      setProgress(`Asking ${index + 1} of ${active.length}`);
      const pair = await Promise.all([
        askPrompt(prompt.id, "chatgpt"),
        askPrompt(prompt.id, "perplexity"),
      ]);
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
  ): Promise<Run | null> {
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId, engine }),
      });
      const payload: unknown = await response.json();
      if (isRun(payload)) return payload;
      setNote(readError(payload));
      return null;
    } catch {
      setNote(`${engineLabel(engine)} could not be reached.`);
      return null;
    }
  }

  return (
    <section className={styles.panel}>
      <div className={styles.metrics}>
        <div>
          <p className={styles.gaugeValue}>{formatShare(overall)}</p>
          <p className={styles.gaugeCaption}>
            {overall.total === 0
              ? "No answers yet."
              : `${overall.mentioned} of ${overall.total} answers name 21 Analytics or 21 Travel Rule.`}
          </p>
          {failed > 0 ? (
            <p className={styles.summary}>
              {failed} {failed === 1 ? "call" : "calls"} failed. This rate uses
              the answers that came back.
            </p>
          ) : null}
        </div>
        <div className={styles.runControl}>
          <button
            type="button"
            className={styles.runButton}
            onClick={runSample}
            disabled={running || active.length === 0}
            aria-busy={running}
          >
            {running ? progress : "Run"}
          </button>
          <p className={styles.summary}>
            {active.length} active {active.length === 1 ? "prompt" : "prompts"},
            once on ChatGPT and once on Perplexity.
          </p>
          {note ? <p className={styles.error}>{note}</p> : null}
        </div>
      </div>

      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.chatgptSwatch} />
          ChatGPT {formatShare(shareOf(runs, "chatgpt"))}
        </span>
        <span className={styles.legendItem}>
          <span className={styles.perplexitySwatch} />
          Perplexity {formatShare(shareOf(runs, "perplexity"))}
        </span>
      </div>

      {weeks.length > 0 ? <WeekChart points={weeks} /> : null}
      {weeks.length > 0 ? <WeekTable points={weeks} /> : null}

      {newestFirst.length > 0 ? (
        <div className={styles.answers}>
          <h2>Answers</h2>
          <div className={styles.runList}>
            {newestFirst.map((run) => (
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
                    <p className={styles.answer}>{run.answer}</p>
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
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function WeekChart({ points }: { points: WeekPoint[] }) {
  const width = 640;
  const height = 200;
  const padLeft = 36;
  const padRight = 12;
  const padTop = 16;
  const padBottom = 28;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const xAt = (index: number) =>
    points.length === 1
      ? padLeft + innerWidth / 2
      : padLeft + (index * innerWidth) / (points.length - 1);
  const yAt = (value: number) => padTop + ((100 - value) / 100) * innerHeight;

  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Weekly share of answers that name the brand"
    >
      {[0, 50, 100].map((tick) => (
        <g key={tick}>
          <line
            className={styles.gridLine}
            x1={padLeft}
            x2={width - padRight}
            y1={yAt(tick)}
            y2={yAt(tick)}
          />
          <text className={styles.axisLabel} x={0} y={yAt(tick) + 4}>
            {tick}
          </text>
        </g>
      ))}
      <ChartLine
        className={styles.chatgptLine}
        d={linePath(points, "chatgpt", xAt, yAt)}
      />
      <ChartLine
        className={styles.perplexityLine}
        d={linePath(points, "perplexity", xAt, yAt)}
      />
      {points.map((point, index) => {
        const chatgpt = sharePercent(point.chatgpt);
        const perplexity = sharePercent(point.perplexity);
        return (
          <g key={point.week}>
            {chatgpt === null ? null : (
              <circle
                className={styles.chatgptDot}
                cx={xAt(index)}
                cy={yAt(chatgpt)}
                r="3.5"
              />
            )}
            {perplexity === null ? null : (
              <circle
                className={styles.perplexityDot}
                cx={xAt(index)}
                cy={yAt(perplexity)}
                r="3.5"
              />
            )}
            <text
              className={styles.axisLabel}
              x={xAt(index)}
              y={height - 6}
              textAnchor="middle"
            >
              {point.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ChartLine({ className, d }: { className: string; d: string }) {
  if (!d) return null;
  return <path className={className} d={d} />;
}

function linePath(
  points: WeekPoint[],
  engine: Engine,
  xAt: (index: number) => number,
  yAt: (value: number) => number,
): string {
  let path = "";
  let drawing = false;
  points.forEach((point, index) => {
    const value = sharePercent(point[engine]);
    if (value === null) {
      drawing = false;
      return;
    }
    path += `${drawing ? "L" : "M"}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`;
    drawing = true;
  });
  return path;
}

function WeekTable({ points }: { points: WeekPoint[] }) {
  return (
    <table className={styles.weekTable}>
      <thead>
        <tr>
          <th>Week of</th>
          <th>ChatGPT</th>
          <th>Perplexity</th>
        </tr>
      </thead>
      <tbody>
        {points.map((point) => (
          <tr key={point.week}>
            <td>{point.label}</td>
            <td>{cell(point.chatgpt)}</td>
            <td>{cell(point.perplexity)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function cell(share: { mentioned: number; total: number }): string {
  if (share.total === 0) return "—";
  return `${formatShare(share)} · ${share.mentioned}/${share.total}`;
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
