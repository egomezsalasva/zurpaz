"use client";

import { type MouseEvent, useEffect, useState } from "react";
import styles from "@/features/dashboard/competitors/competitors.module.css";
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
import {
  type CompetitorSample,
  colorForName,
  formatNameShare,
  ratePercent,
} from "@/lib/competitors";

export function CompetitorChart({
  samples,
  names,
  colors,
  brandName,
  focusNames,
  mutedNames = [],
}: {
  samples: CompetitorSample[];
  names: string[];
  colors?: Record<string, string>;
  brandName?: string;
  focusNames: string[];
  mutedNames?: string[];
}) {
  const [tip, setTip] = useState<CompetitorTip | null>(null);
  const mutedSet = new Set(mutedNames);
  const scopedNames = focusNames.length > 0 ? focusNames : names;
  const targetRange = scaleRange(rateBounds(samples, scopedNames));
  const drawOrder = [...names].sort((left, right) => {
    const leftBrand = brandName && left === brandName ? 1 : 0;
    const rightBrand = brandName && right === brandName ? 1 : 0;
    if (leftBrand !== rightBrand) return leftBrand - rightBrand;
    const leftMuted = mutedSet.has(left) ? 0 : 1;
    const rightMuted = mutedSet.has(right) ? 0 : 1;
    return leftMuted - rightMuted;
  });

  useEffect(() => {
    if (tip && focusNames.length > 0 && !focusNames.includes(tip.name)) {
      setTip(null);
    }
  }, [focusNames, tip]);

  function seriesColor(name: string): string {
    const base = colorForName(name, names, colors);
    if (focusNames.length > 0 && !focusNames.includes(name)) {
      return fadedSolid(base, 0.18);
    }
    if (mutedSet.has(name)) return fadedSolid(base, 0.2);
    return base;
  }

  return (
    <ChartFrame
      ariaLabel="Competitor Visibility by run"
      height={280}
      fill
      padBottom={48}
      yMin={targetRange.yMin}
      yMax={targetRange.yMax}
      tip={
        tip
          ? {
              left: tip.left,
              top: tip.top,
              align: tip.align,
              content: (
                <>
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
          innerWidth,
          sameRateStep,
          yAt,
          tipFromEvent,
          plotClipPath,
          styles: chart,
        } = layout;
        const xCenter = (index: number) =>
          samples.length === 1
            ? padLeft + innerWidth / 2
            : padLeft + (index / (samples.length - 1)) * innerWidth;
        const xAt = (sample: CompetitorSample, index: number, name: string) =>
          xCenter(index) + sameRateShift(sample, name, names, sameRateStep);

        function showTip(
          event: MouseEvent<SVGElement>,
          sample: CompetitorSample,
          name: string,
        ) {
          setTip({ sample, name, ...tipFromEvent(event) });
        }

        function isActiveSeries(name: string): boolean {
          return focusNames.length === 0 || focusNames.includes(name);
        }

        function renderLine(name: string) {
          const d = linePath(samples, name, xAt, yAt);
          if (!d) return null;
          const isBrand = Boolean(brandName && name === brandName);
          return (
            <path
              key={`${name}-line`}
              className={
                isBrand ? styles.competitorLineBrand : styles.competitorLine
              }
              d={d}
              stroke={seriesColor(name)}
            />
          );
        }

        function renderDot(
          name: string,
          sample: CompetitorSample,
          index: number,
        ) {
          const share = sample.rates[name];
          if (!share || share.total === 0) return null;
          const isBrand = Boolean(brandName && name === brandName);
          const cx = xAt(sample, index, name);
          const cy = yAt(ratePercent(share));
          const fill = seriesColor(name);
          if (isBrand) {
            const tip = 6.5;
            const size = tip * Math.SQRT2;
            return (
              <rect
                key={`${sample.sampleId}-${name}`}
                className={styles.competitorDiamondBrand}
                x={cx - size / 2}
                y={cy - size / 2}
                width={size}
                height={size}
                rx={0.5}
                ry={0.5}
                transform={`rotate(45 ${cx} ${cy})`}
                fill={fill}
              />
            );
          }
          return (
            <circle
              key={`${sample.sampleId}-${name}`}
              className={styles.competitorDot}
              cx={cx}
              cy={cy}
              r={DOT_RADIUS}
              fill={fill}
            />
          );
        }

        const inactiveNames = drawOrder.filter((name) => !isActiveSeries(name));
        const activeNames = drawOrder.filter((name) => isActiveSeries(name));

        return (
          <>
            <g clipPath={plotClipPath}>
              {inactiveNames.map((name) => renderLine(name))}
              {samples.flatMap((sample, index) =>
                inactiveNames.map((name) => renderDot(name, sample, index)),
              )}
            </g>
            {activeNames.map((name) => renderLine(name))}
            {samples.flatMap((sample, index) =>
              activeNames.map((name) => renderDot(name, sample, index)),
            )}
            {samples.length <= 8
              ? samples.map((sample, index) => (
                  <text
                    key={`${sample.sampleId}-label`}
                    className={chart.axisLabel}
                    x={xCenter(index)}
                    y={height - 18}
                    textAnchor="middle"
                  >
                    <tspan x={xCenter(index)} suppressHydrationWarning>
                      {dateLabel.format(new Date(sample.startedAt))}
                    </tspan>
                    <tspan x={xCenter(index)} dy="12" suppressHydrationWarning>
                      {clockLabel.format(new Date(sample.startedAt))}
                    </tspan>
                  </text>
                ))
              : null}
            {samples.flatMap((sample, index) =>
              activeNames.map((name) => {
                const share = sample.rates[name];
                if (!share || share.total === 0) return null;
                return (
                  <g key={`${sample.sampleId}-${name}-hit`}>
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: SVG chart dots are the hover targets */}
                    <circle
                      className={chart.hit}
                      aria-label={`${name} · ${formatNameShare({ ...share, name })} · ${timeLabel.format(new Date(sample.startedAt))}`}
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
          </>
        );
      }}
    </ChartFrame>
  );
}

/** Mix toward the chart background so faded series stay opaque (dots cover lines). */
function fadedSolid(color: string, amount: number): string {
  return `color-mix(in srgb, ${color} ${Math.round(amount * 100)}%, var(--color-bg))`;
}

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

type CompetitorTip = ChartTipPlacement & {
  sample: CompetitorSample;
  name: string;
};
