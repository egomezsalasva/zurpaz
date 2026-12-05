"use client";

import { type MouseEvent, useEffect, useState } from "react";
import {
  sampleCost,
  sampleCostEstimated,
} from "@/features/dashboard/visibility/chart/sample-cost";
import styles from "@/features/dashboard/visibility/visibility.module.css";
import {
  ChartFrame,
  type ChartTipPlacement,
} from "@/features/shared/chart/ChartFrame";
import { DOT_RADIUS, scaleRange } from "@/features/shared/chart/chart-math";
import {
  clockLabel,
  dateLabel,
  timeLabel,
} from "@/features/shared/dates/date-format";
import { formatCost } from "@/lib/cost";
import {
  ENGINES,
  type Engine,
  engineLabel,
  type Run,
} from "@/lib/runs/run-fields";
import {
  type EngineSample,
  formatShare,
  type SamplePoint,
  samplesOf,
} from "@/lib/visibility/visibility";

type Tip = ChartTipPlacement & {
  sample: SamplePoint;
  engine: Engine | null;
};

export function RunChart({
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
  const [tip, setTip] = useState<Tip | null>(null);
  const scopedEngines = focusEngines.length > 0 ? focusEngines : [...ENGINES];
  const targetRange =
    focusEngines.length === 0
      ? { yMin: 0, yMax: 100 }
      : scaleRange(engineRateBounds(samples, scopedEngines), {
          clampMax: 100,
        });

  function engineDimmed(engine: Engine): boolean {
    return focusEngines.length > 0 && !focusEngines.includes(engine);
  }

  useEffect(() => {
    if (
      tip?.engine &&
      focusEngines.length > 0 &&
      !focusEngines.includes(tip.engine)
    ) {
      setTip(null);
    }
  }, [focusEngines, tip]);

  return (
    <ChartFrame
      ariaLabel="Each run. Hover a dot for that engine, or the square for the whole run."
      height={236}
      padBottom={72}
      yMin={targetRange.yMin}
      yMax={targetRange.yMax}
      tip={
        tip
          ? {
              left: tip.left,
              top: tip.top,
              align: tip.align,
              content:
                tip.engine === null ? (
                  <>
                    <p suppressHydrationWarning>
                      {timeLabel.format(new Date(tip.sample.startedAt))}
                    </p>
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
                    <p suppressHydrationWarning>
                      {timeLabel.format(new Date(tip.sample.startedAt))}
                    </p>
                  </>
                ),
            }
          : null
      }
    >
      {(layout) => {
        const {
          height,
          padLeft,
          padTop,
          innerWidth,
          innerHeight,
          sameRateStep,
          yAt,
          tipFromEvent,
          styles: chart,
        } = layout;
        const columnCount = Math.max(samples.length, 1);
        const xCenter = (index: number) =>
          padLeft + ((index + 0.5) * innerWidth) / columnCount;
        const xAt = (sample: SamplePoint, index: number, engine: Engine) =>
          xCenter(index) + sameRateShift(sample, engine, sameRateStep);
        const runMarkY = padTop + innerHeight + 28;

        function showTip(
          event: MouseEvent<SVGElement>,
          sample: SamplePoint,
          engine: Engine | null,
        ) {
          setTip({ sample, engine, ...tipFromEvent(event) });
        }

        return (
          <>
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
              ENGINES.filter((engine) => sample[engine].calls > 0).map(
                (engine) => (
                  <circle
                    key={`${sample.sampleId}-${engine}`}
                    className={dotClass(engine, sample[engine])}
                    cx={xAt(sample, index, engine)}
                    cy={yAt(dotHeight(sample[engine]))}
                    r={DOT_RADIUS}
                    opacity={engineDimmed(engine) ? 0.18 : 1}
                  />
                ),
              ),
            )}
            {samples.map((sample, index) => {
              const isActive = sample.sampleId === activeSampleId;
              // Dense charts: only label the selected run so dates stay readable.
              if (samples.length > 8 && !isActive) return null;
              return (
                <text
                  key={`${sample.sampleId}-label`}
                  className={
                    isActive
                      ? `${chart.axisLabel} ${chart.axisLabelActive}`
                      : chart.axisLabel
                  }
                  x={xCenter(index)}
                  y={height - 22}
                  textAnchor="middle"
                >
                  <tspan x={xCenter(index)} suppressHydrationWarning>
                    {dateLabel.format(new Date(sample.startedAt))}
                  </tspan>
                  <tspan x={xCenter(index)} dy="12" suppressHydrationWarning>
                    {clockLabel.format(new Date(sample.startedAt))}
                  </tspan>
                </text>
              );
            })}
            {samples.map((sample, index) => (
              <g key={`${sample.sampleId}-mark-hit`}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG run marks are the hover targets */}
                <rect
                  className={chart.hit}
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
              ENGINES.filter((engine) => sample[engine].calls > 0).map(
                (engine) => {
                  if (engineDimmed(engine)) return null;
                  return (
                    <g key={`${sample.sampleId}-${engine}-hit`}>
                      {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG chart dots are the hover targets */}
                      <circle
                        className={chart.hit}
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
                },
              ),
            )}
          </>
        );
      }}
    </ChartFrame>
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

function runTipText(sample: SamplePoint): string {
  const when = timeLabel.format(new Date(sample.startedAt));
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
  })} · ${timeLabel.format(new Date(sample.startedAt))}`;
}
