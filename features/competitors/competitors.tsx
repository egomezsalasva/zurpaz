"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";
import {
  colorForName,
  competitorSamplesOf,
  formatNameShare,
  landscapeEntities,
  overallEntityShares,
  ratePercent,
  type CompetitorSample,
} from "@/lib/competitors";
import type { Run } from "@/lib/run-fields";
import styles from "@/app/page.module.css";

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

const timeLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  hourCycle: "h23",
});

export function Competitors({
  runs,
  brandNames,
  competitorNames,
}: {
  runs: Run[];
  brandNames: string[];
  competitorNames: string[];
}) {
  const entities = landscapeEntities(brandNames, competitorNames);
  const names = entities.map((entity) => entity.label);
  const shares = overallEntityShares(runs, entities);
  const samples = competitorSamplesOf(runs, entities);
  const [focusNames, setFocusNames] = useState<string[]>([]);

  function toggleFocus(name: string) {
    setFocusNames((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  if (names.length === 0) {
    return <p className={styles.summary}>No brand names or competitors yet.</p>;
  }

  return (
    <div className={styles.dashboard}>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Share of voice</h2>
        <p className={styles.summary}>
          Share of answers that name each company.
        </p>
        <table className={styles.shareTable}>
          <thead>
            <tr>
              <th scope="col">Company</th>
              <th scope="col">Share of voice</th>
            </tr>
          </thead>
          <tbody>
            {shares.map((share) => {
              const active = focusNames.includes(share.name);
              return (
                <tr
                  key={share.name}
                  className={active ? styles.shareRowActive : styles.shareRow}
                  onClick={() => toggleFocus(share.name)}
                >
                  <td>
                    <span className={styles.shareCompany}>
                      <span
                        className={styles.shareSwatch}
                        style={{
                          background: colorForName(share.name, names),
                        }}
                      />
                      {share.name}
                    </span>
                  </td>
                  <td className={styles.shareValue}>
                    {formatNameShare(share)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Competitor visibility</h2>
        <div className={styles.legend}>
          {names.map((name) => (
            <button
              key={name}
              type="button"
              className={
                focusNames.includes(name)
                  ? `${styles.legendItem} ${styles.legendItemActive}`
                  : styles.legendItem
              }
              onClick={() => toggleFocus(name)}
            >
              <span
                className={styles.shareSwatch}
                style={{ background: colorForName(name, names) }}
              />
              {name}
            </button>
          ))}
        </div>
        {samples.length === 0 ? (
          <p className={styles.summary}>Run prompts to see the chart.</p>
        ) : (
          <CompetitorChart
            samples={samples}
            names={names}
            focusNames={focusNames}
          />
        )}
      </section>
    </div>
  );
}

function CompetitorChart({
  samples,
  names,
  focusNames,
}: {
  samples: CompetitorSample[];
  names: string[];
  focusNames: string[];
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<CompetitorTip | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const scopedNames = focusNames.length > 0 ? focusNames : names;
  const targetRange = scaleRange(rateBounds(samples, scopedNames));
  const rangeRef = useRef(targetRange);
  const [range, setRange] = useState(targetRange);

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
    if (tip && focusNames.length > 0 && !focusNames.includes(tip.name)) {
      setTip(null);
    }
  }, [focusNames, tip]);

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
  const height = 280;
  const scale = chartWidth > 0 ? chartWidth / width : 1;
  const sameRateStep = DOT_RADIUS * 2 - SAME_RATE_OVERLAP_PX / scale;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 48;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const { yMin, yMax } = range;
  const span = Math.max(yMax - yMin, 0.0001);
  const ticks = yTicks(yMin, yMax);
  const xCenter = (index: number) =>
    samples.length === 1
      ? padLeft + innerWidth / 2
      : padLeft + (index / (samples.length - 1)) * innerWidth;
  const xAt = (sample: CompetitorSample, index: number, name: string) =>
    xCenter(index) + sameRateShift(sample, name, names, sameRateStep);
  const yAt = (value: number) => padTop + ((yMax - value) / span) * innerHeight;

  function showTip(
    event: MouseEvent<SVGElement>,
    sample: CompetitorSample,
    name: string,
  ) {
    const wrap = wrapRef.current?.getBoundingClientRect();
    const dot = event.currentTarget.getBoundingClientRect();
    if (!wrap) return;
    const left = dot.left + dot.width / 2 - wrap.left;
    const align =
      left < 110 ? "start" : left > wrap.width - 110 ? "end" : "center";
    setTip({
      sample,
      name,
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
        aria-label="Competitor visibility by run"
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
        {names.map((name) => {
          const dimmed = focusNames.length > 0 && !focusNames.includes(name);
          const d = linePath(samples, name, xAt, yAt);
          if (!d) return null;
          return (
            <path
              key={`${name}-line`}
              className={styles.competitorLine}
              d={d}
              stroke={colorForName(name, names)}
              opacity={dimmed ? 0.18 : 1}
            />
          );
        })}
        {samples.flatMap((sample, index) =>
          names.map((name) => {
            const share = sample.rates[name];
            if (!share || share.total === 0) return null;
            const dimmed = focusNames.length > 0 && !focusNames.includes(name);
            return (
              <circle
                key={`${sample.sampleId}-${name}`}
                className={styles.competitorDot}
                cx={xAt(sample, index, name)}
                cy={yAt(ratePercent(share))}
                r={DOT_RADIUS}
                fill={colorForName(name, names)}
                opacity={dimmed ? 0.18 : 1}
              />
            );
          }),
        )}
        {samples.length <= 8
          ? samples.map((sample, index) => (
              <text
                key={`${sample.sampleId}-label`}
                className={styles.axisLabel}
                x={xCenter(index)}
                y={height - 18}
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
        {samples.flatMap((sample, index) =>
          names.map((name) => {
            const share = sample.rates[name];
            if (!share || share.total === 0) return null;
            const inactive =
              focusNames.length > 0 && !focusNames.includes(name);
            if (inactive) return null;
            return (
              <g key={`${sample.sampleId}-${name}-hit`}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG chart dots are the hover targets */}
                <circle
                  className={styles.hit}
                  aria-label={`${name} · ${formatNameShare({ ...share, name })} · ${timeLabel.format(new Date(sample.startedAt))} UTC`}
                  cx={xAt(sample, index, name)}
                  cy={yAt(ratePercent(share))}
                  r={
                    namesAtSameRate(sample, name, names).length < 2
                      ? 12
                      : DOT_RADIUS
                  }
                  onMouseEnter={(event) => showTip(event, sample, name)}
                  onMouseLeave={() => setTip(null)}
                />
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
          <p>{tip.name}</p>
          <p>
            {formatNameShare({
              ...tip.sample.rates[tip.name],
              name: tip.name,
            })}
            {" · "}
            {tip.sample.rates[tip.name]?.mentioned ?? 0} of{" "}
            {tip.sample.rates[tip.name]?.total ?? 0}
          </p>
          <p>{timeLabel.format(new Date(tip.sample.startedAt))} UTC</p>
        </div>
      ) : null}
    </div>
  );
}

const DOT_RADIUS = 4.5;
const SAME_RATE_OVERLAP_PX = 2;

function rateBounds(
  samples: CompetitorSample[],
  names: string[],
): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const sample of samples) {
    for (const name of names) {
      const share = sample.rates[name];
      if (!share || share.total === 0) continue;
      const value = ratePercent(share);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: 0, max: 1 };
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
      yMax: bounds.max + pad,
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
  sample: CompetitorSample,
  name: string,
  names: string[],
  step: number,
): number {
  const same = namesAtSameRate(sample, name, names);
  if (same.length < 2) return 0;
  const slot = same.indexOf(name);
  return (slot - (same.length - 1) / 2) * step;
}

function namesAtSameRate(
  sample: CompetitorSample,
  name: string,
  names: string[],
): string[] {
  const share = sample.rates[name];
  if (!share || share.total === 0) return [];
  const height = ratePercent(share);
  return names.filter((item) => {
    const other = sample.rates[item];
    return other && other.total > 0 && ratePercent(other) === height;
  });
}

function linePath(
  samples: CompetitorSample[],
  name: string,
  xAt: (sample: CompetitorSample, index: number, name: string) => number,
  yAt: (value: number) => number,
): string {
  let path = "";
  let drawing = false;
  samples.forEach((sample, index) => {
    const share = sample.rates[name];
    if (!share || share.total === 0) {
      drawing = false;
      return;
    }
    const command = drawing ? "L" : "M";
    path += `${command}${xAt(sample, index, name).toFixed(1)} ${yAt(ratePercent(share)).toFixed(1)}`;
    drawing = true;
  });
  return path;
}

function tipAlignClass(align: CompetitorTip["align"]): string {
  if (align === "start") return styles.tipStart;
  if (align === "end") return styles.tipEnd;
  return styles.tipCenter;
}

type CompetitorTip = {
  sample: CompetitorSample;
  name: string;
  left: number;
  top: number;
  align: "start" | "center" | "end";
};
