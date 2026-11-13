"use client";

import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import chart from "@/features/shared/chart/chart.module.css";
import {
  DOT_RADIUS,
  formatTick,
  lerp,
  SAME_RATE_OVERLAP_PX,
  yTicks,
} from "@/features/shared/chart/chart-math";

export type ChartTipAlign = "start" | "center" | "end";

export type ChartTipPlacement = {
  left: number;
  top: number;
  align: ChartTipAlign;
};

export type ChartLayout = {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  innerWidth: number;
  innerHeight: number;
  chartWidth: number;
  sameRateStep: number;
  yMin: number;
  yMax: number;
  yAt: (value: number) => number;
  wrapRef: RefObject<HTMLDivElement | null>;
  tipFromEvent: (event: MouseEvent<SVGElement>) => ChartTipPlacement;
  /** Clip series to the plot area so strokes/dots don't cover axis labels. */
  plotClipPath: string;
  styles: typeof chart;
};

const DEFAULT_WIDTH = 640;
const DEFAULT_PAD_LEFT = 36;
const DEFAULT_PAD_RIGHT = 16;
const DEFAULT_PAD_TOP = 16;

export function tipAlignClass(align: ChartTipAlign): string {
  if (align === "start") return chart.tipStart;
  if (align === "end") return chart.tipEnd;
  return chart.tipCenter;
}

export function ChartFrame({
  ariaLabel,
  height: heightProp,
  fill = false,
  padBottom = 48,
  width = DEFAULT_WIDTH,
  yMin: targetYMin,
  yMax: targetYMax,
  tip,
  children,
}: {
  ariaLabel: string;
  height: number;
  /** Stretch to parent height; `height` is the minimum viewBox height. */
  fill?: boolean;
  padBottom?: number;
  width?: number;
  yMin: number;
  yMax: number;
  tip: (ChartTipPlacement & { content: ReactNode }) | null;
  children: (layout: ChartLayout) => ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const clipId = useId().replace(/:/g, "");
  const [box, setBox] = useState({ width: 0, height: 0 });
  const targetRange = { yMin: targetYMin, yMax: targetYMax };
  const rangeRef = useRef(targetRange);
  const [range, setRange] = useState(targetRange);

  // Measure before paint so fill charts don't first draw at heightProp then jump.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => {
      const rect = wrap.getBoundingClientRect();
      setBox((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  // Animate toward the latest target range; depend on yMin/yMax primitives only.
  // biome-ignore lint/correctness/useExhaustiveDependencies: targetRange object identity changes every render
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

  const measured = box.width > 0 && box.height > 0;
  const chartWidth = box.width;
  const height =
    fill && measured
      ? Math.max(heightProp, Math.round(width * (box.height / box.width)))
      : heightProp;
  // Fill mode: wait for a real box so the viewBox aspect matches the container.
  const showPlot = !fill || measured;
  const padLeft = DEFAULT_PAD_LEFT;
  const padRight = DEFAULT_PAD_RIGHT;
  const padTop = DEFAULT_PAD_TOP;
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const { yMin, yMax } = range;
  const span = Math.max(yMax - yMin, 0.0001);
  const ticks = yTicks(yMin, yMax);
  const scale = chartWidth > 0 ? chartWidth / width : 1;
  const sameRateStep = DOT_RADIUS * 2 - SAME_RATE_OVERLAP_PX / scale;
  const yAt = (value: number) => padTop + ((yMax - value) / span) * innerHeight;

  function tipFromEvent(event: MouseEvent<SVGElement>): ChartTipPlacement {
    const wrap = wrapRef.current?.getBoundingClientRect();
    const dot = event.currentTarget.getBoundingClientRect();
    const left = wrap ? dot.left + dot.width / 2 - wrap.left : 0;
    return {
      left,
      top: wrap ? dot.top - wrap.top : 0,
      align: "center",
    };
  }

  const layout: ChartLayout = {
    width,
    height,
    padLeft,
    padRight,
    padTop,
    padBottom,
    innerWidth,
    innerHeight,
    chartWidth,
    sameRateStep,
    yMin,
    yMax,
    yAt,
    wrapRef,
    tipFromEvent,
    plotClipPath: `url(#${clipId})`,
    styles: chart,
  };

  return (
    <div
      className={
        fill ? `${chart.chartWrap} ${chart.chartWrapFill}` : chart.chartWrap
      }
      ref={wrapRef}
    >
      {showPlot ? (
        <svg
          className={fill ? `${chart.chart} ${chart.chartFill}` : chart.chart}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={padLeft}
                y={padTop}
                width={innerWidth}
                height={innerHeight}
              />
            </clipPath>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className={chart.gridLine}
                x1={padLeft}
                x2={width - padRight}
                y1={yAt(tick)}
                y2={yAt(tick)}
              />
              <text className={chart.axisLabel} x={0} y={yAt(tick) + 4}>
                {formatTick(tick)}
              </text>
            </g>
          ))}
          {children(layout)}
        </svg>
      ) : null}
      {tip && showPlot ? (
        <div
          className={`${chart.tip} ${tipAlignClass(tip.align)}`}
          style={{ left: tip.left, top: tip.top }}
          role="tooltip"
        >
          {tip.content}
        </div>
      ) : null}
    </div>
  );
}
