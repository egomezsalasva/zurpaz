"use client";

import { type MouseEvent, useRef, useState } from "react";
import styles from "@/features/dashboard/competitors/competitors.module.css";
import { colorForName, type NameShare } from "@/lib/brand/competitors";

const OUTER = 120;
const OUTER_BRAND = 124;
const INNER = 66;
const SIZE = OUTER_BRAND * 2 + 4;
const CENTER = SIZE / 2;
const GAP = 0.03;

type PieTip = {
  name: string;
  percent: number;
};

type HoverTip = PieTip & {
  left: number;
  top: number;
};

export function ShareOfVoicePie({
  shares,
  names,
  colors,
  brandName,
}: {
  shares: NameShare[];
  names: string[];
  colors?: Record<string, string>;
  brandName?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hoveredTip, setHoveredTip] = useState<HoverTip | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const totalMentions = shares.reduce((sum, share) => sum + share.mentioned, 0);
  const brandLabel = brandName ?? names[0];
  const brandEmphasized = !hoveredTip || hoveredTip.name === brandLabel;
  const slices = totalMentions > 0 ? pieSlices(shares) : [];
  const brandSlice = brandLabel
    ? slices.find((slice) => slice.name === brandLabel)
    : undefined;
  const firstSlice = slices.find((slice) => slice.percent > 0);
  const defaultTip: PieTip | null =
    brandSlice && brandSlice.percent > 0
      ? { name: brandSlice.name, percent: brandSlice.percent }
      : firstSlice
        ? { name: firstSlice.name, percent: firstSlice.percent }
        : null;
  const centerTip = hoveredTip ?? defaultTip;

  function tipFromEvent(event: MouseEvent<SVGElement>): {
    left: number;
    top: number;
  } {
    const bounds = wrapRef.current?.getBoundingClientRect();
    if (!bounds) return { left: 0, top: 0 };
    return {
      left: event.clientX - bounds.left,
      top: event.clientY - bounds.top,
    };
  }

  function showHoverTip(event: MouseEvent<SVGElement>, slice: PieSlice) {
    setHoveredTip({
      name: slice.name,
      percent: slice.percent,
      ...tipFromEvent(event),
    });
  }

  if (shares.length === 0) return null;

  return (
    <div className={styles.pieLayout}>
      <div className={styles.pieVisual} ref={wrapRef}>
        <svg
          className={styles.pieSvg}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label="Competitor Distribution"
        >
          {totalMentions === 0 ? (
            <>
              <circle
                className={styles.pieEmpty}
                cx={CENTER}
                cy={CENTER}
                r={OUTER}
              />
              <circle
                className={styles.pieHole}
                cx={CENTER}
                cy={CENTER}
                r={INNER}
              />
            </>
          ) : (
            <>
              {[...slices]
                .sort((left, right) => {
                  const leftBrand = left.name === brandLabel ? 1 : 0;
                  const rightBrand = right.name === brandLabel ? 1 : 0;
                  return leftBrand - rightBrand;
                })
                .map((slice) => {
                  if (slice.percent <= 0) return null;
                  const isBrand = slice.name === brandLabel;
                  // Brand is a full wedge scaled out; the hole circle keeps the
                  // inner circumference aligned while transform animates.
                  const path = isBrand
                    ? pieWedgePath(
                        CENTER,
                        CENTER,
                        OUTER_BRAND,
                        slice.start,
                        slice.end,
                      )
                    : donutPath(
                        CENTER,
                        CENTER,
                        OUTER,
                        INNER,
                        slice.start,
                        slice.end,
                      );
                  return (
                    // biome-ignore lint/a11y/noStaticElementInteractions: hover drives pie tooltips
                    <path
                      key={slice.name}
                      className={styles.pieSlice}
                      d={path}
                      fill={colorForName(slice.name, names, colors)}
                      style={
                        isBrand
                          ? {
                              transform: brandEmphasized
                                ? "scale(1)"
                                : `scale(${OUTER / OUTER_BRAND})`,
                            }
                          : undefined
                      }
                      aria-label={`${slice.name}: ${formatPercent(slice.percent)} of mentions`}
                      onMouseEnter={(event) => showHoverTip(event, slice)}
                      onMouseMove={(event) => showHoverTip(event, slice)}
                      onMouseLeave={() => setHoveredTip(null)}
                    />
                  );
                })}
              <circle
                className={styles.pieHole}
                cx={CENTER}
                cy={CENTER}
                r={INNER}
              />
            </>
          )}
        </svg>
        {centerTip ? (
          <div className={styles.pieTipCenter} role="tooltip">
            <p>{centerTip.name}</p>
            <p>{formatPercent(centerTip.percent)}</p>
          </div>
        ) : null}
        {hoveredTip ? (
          <div
            className={styles.pieTip}
            style={{ left: hoveredTip.left, top: hoveredTip.top }}
            role="tooltip"
          >
            <p>{hoveredTip.name}</p>
            <p>{formatPercent(hoveredTip.percent)}</p>
          </div>
        ) : null}
      </div>

      <div className={styles.pieLegendAccordion}>
        <button
          type="button"
          className={styles.pieLegendToggle}
          aria-expanded={legendOpen}
          aria-controls="competitor-distribution-legend"
          aria-label={legendOpen ? "Hide legend" : "Show legend"}
          onClick={() => setLegendOpen((open) => !open)}
        >
          <span
            className={
              legendOpen ? styles.pieLegendChevronOpen : styles.pieLegendChevron
            }
            aria-hidden
          >
            <PieLegendChevron />
          </span>
        </button>
        <div
          className={
            legendOpen ? styles.pieLegendPanelOpen : styles.pieLegendPanel
          }
          id="competitor-distribution-legend"
          aria-hidden={!legendOpen}
        >
          <div className={styles.pieLegendPanelInner}>
            <ul className={styles.pieLegend}>
              {shares.map((share) => {
                const slice = slices.find((item) => item.name === share.name);
                const percent = slice?.percent ?? 0;
                const hovered = centerTip?.name === share.name;
                const isBrand = Boolean(
                  brandLabel && share.name === brandLabel,
                );
                return (
                  <li key={share.name}>
                    <div
                      className={
                        hovered
                          ? `${styles.pieLegendItem} ${styles.pieLegendItemHover}`
                          : styles.pieLegendItem
                      }
                    >
                      <span
                        className={
                          isBrand
                            ? styles.shareSwatchDiamond
                            : styles.shareSwatch
                        }
                        style={{
                          background: colorForName(share.name, names, colors),
                        }}
                      />
                      <span className={styles.pieLegendName}>{share.name}</span>
                      <span className={styles.pieLegendValue}>
                        {totalMentions === 0 ? "—" : formatPercent(percent)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function PieLegendChevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M3.5 5.25 7 8.75l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type PieSlice = NameShare & {
  percent: number;
  start: number;
  end: number;
};

function formatPercent(value: number): string {
  if (value > 0 && value < 1) return "<1%";
  return `${Math.round(value)}%`;
}

function pieSlices(shares: NameShare[]): PieSlice[] {
  const totalMentions = shares.reduce((sum, share) => sum + share.mentioned, 0);
  const weights = shares.map((share) =>
    totalMentions > 0 ? share.mentioned / totalMentions : 0,
  );
  const gapTotal =
    GAP * shares.filter((_, index) => (weights[index] ?? 0) > 0).length;
  const usable = Math.max(0, Math.PI * 2 - gapTotal);

  let angle = -Math.PI / 2;
  return shares.map((share, index) => {
    const weight = weights[index] ?? 0;
    if (weight <= 0) {
      return { ...share, percent: 0, start: angle, end: angle };
    }
    const sweep = weight * usable;
    const start = angle + GAP / 2;
    const end = start + sweep;
    angle = end + GAP / 2;
    return {
      ...share,
      percent: weight * 100,
      start,
      end,
    };
  });
}

function pieWedgePath(
  cx: number,
  cy: number,
  outer: number,
  start: number,
  end: number,
): string {
  const sweep = end - start;
  if (sweep <= 0) return `M ${cx} ${cy}`;

  if (sweep >= Math.PI * 2 - 1e-6) {
    return [
      `M ${cx + outer} ${cy}`,
      `A ${outer} ${outer} 0 1 1 ${cx - outer} ${cy}`,
      `A ${outer} ${outer} 0 1 1 ${cx + outer} ${cy}`,
      "Z",
    ].join(" ");
  }

  const ox0 = cx + outer * Math.cos(start);
  const oy0 = cy + outer * Math.sin(start);
  const ox1 = cx + outer * Math.cos(end);
  const oy1 = cy + outer * Math.sin(end);
  const large = sweep > Math.PI ? 1 : 0;

  return [
    `M ${cx} ${cy}`,
    `L ${ox0} ${oy0}`,
    `A ${outer} ${outer} 0 ${large} 1 ${ox1} ${oy1}`,
    "Z",
  ].join(" ");
}

function donutPath(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  start: number,
  end: number,
): string {
  const sweep = end - start;
  if (sweep <= 0) return `M ${cx} ${cy}`;

  if (sweep >= Math.PI * 2 - 1e-6) {
    return [
      `M ${cx + outer} ${cy}`,
      `A ${outer} ${outer} 0 1 1 ${cx - outer} ${cy}`,
      `A ${outer} ${outer} 0 1 1 ${cx + outer} ${cy}`,
      `M ${cx + inner} ${cy}`,
      `A ${inner} ${inner} 0 1 0 ${cx - inner} ${cy}`,
      `A ${inner} ${inner} 0 1 0 ${cx + inner} ${cy}`,
    ].join(" ");
  }

  const ox0 = cx + outer * Math.cos(start);
  const oy0 = cy + outer * Math.sin(start);
  const ox1 = cx + outer * Math.cos(end);
  const oy1 = cy + outer * Math.sin(end);
  const ix0 = cx + inner * Math.cos(end);
  const iy0 = cy + inner * Math.sin(end);
  const ix1 = cx + inner * Math.cos(start);
  const iy1 = cy + inner * Math.sin(start);
  const large = sweep > Math.PI ? 1 : 0;

  return [
    `M ${ox0} ${oy0}`,
    `A ${outer} ${outer} 0 ${large} 1 ${ox1} ${oy1}`,
    `L ${ix0} ${iy0}`,
    `A ${inner} ${inner} 0 ${large} 0 ${ix1} ${iy1}`,
    "Z",
  ].join(" ");
}
