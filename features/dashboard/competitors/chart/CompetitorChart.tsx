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
  brandColors,
  focusNames,
}: {
  samples: CompetitorSample[];
  names: string[];
  brandColors?: Record<string, string>;
  focusNames: string[];
}) {
  const [tip, setTip] = useState<CompetitorTip | null>(null);
  const scopedNames = focusNames.length > 0 ? focusNames : names;
  const targetRange = scaleRange(rateBounds(samples, scopedNames));

  useEffect(() => {
    if (tip && focusNames.length > 0 && !focusNames.includes(tip.name)) {
      setTip(null);
    }
  }, [focusNames, tip]);

  return (
    <ChartFrame
      ariaLabel="Competitor visibility by run"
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
                  <p>{timeLabel.format(new Date(tip.sample.startedAt))} UTC</p>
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

        return (
          <>
            {names.map((name) => {
              const dimmed =
                focusNames.length > 0 && !focusNames.includes(name);
              const d = linePath(samples, name, xAt, yAt);
              if (!d) return null;
              return (
                <path
                  key={`${name}-line`}
                  className={styles.competitorLine}
                  d={d}
                  stroke={colorForName(name, names, brandColors)}
                  opacity={dimmed ? 0.18 : 1}
                />
              );
            })}
            {samples.flatMap((sample, index) =>
              names.map((name) => {
                const share = sample.rates[name];
                if (!share || share.total === 0) return null;
                const dimmed =
                  focusNames.length > 0 && !focusNames.includes(name);
                return (
                  <circle
                    key={`${sample.sampleId}-${name}`}
                    className={styles.competitorDot}
                    cx={xAt(sample, index, name)}
                    cy={yAt(ratePercent(share))}
                    r={DOT_RADIUS}
                    fill={colorForName(name, names, brandColors)}
                    opacity={dimmed ? 0.18 : 1}
                  />
                );
              }),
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
                      className={chart.hit}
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
          </>
        );
      }}
    </ChartFrame>
  );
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
