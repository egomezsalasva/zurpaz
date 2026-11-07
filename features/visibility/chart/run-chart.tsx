"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";
import {
  DOT_RADIUS,
  formatTick,
  lerp,
  SAME_RATE_OVERLAP_PX,
  scaleRange,
  yTicks,
} from "@/features/shared/chart/chart-math";
import {
  clockLabel,
  dateLabel,
  timeLabel,
} from "@/features/shared/dates/date-format";
import {
  sampleCost,
  sampleCostEstimated,
} from "@/features/visibility/chart/sample-cost";
import styles from "@/features/visibility/visibility.module.css";
import { formatCost } from "@/lib/cost";
import { ENGINES, type Engine, engineLabel, type Run } from "@/lib/run-fields";
import {
  type EngineSample,
  formatShare,
  type SamplePoint,
  samplesOf,
} from "@/lib/visibility";

type Tip = {
  sample: SamplePoint;
  engine: Engine | null;
  left: number;
  top: number;
  align: "start" | "center" | "end";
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
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const scopedEngines = focusEngines.length > 0 ? focusEngines : [...ENGINES];
  const targetRange =
    focusEngines.length === 0
      ? { yMin: 0, yMax: 100 }
      : scaleRange(engineRateBounds(samples, scopedEngines), {
          clampMax: 100,
        });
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
