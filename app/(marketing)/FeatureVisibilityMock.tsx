"use client";

import { useEffect, useRef, useState } from "react";
import { CheckMarkIcon } from "@/features/shared/icons/CheckMarkIcon";
import styles from "./marketing.module.css";

const DAYS = [
  { label: "Mon", markX: 90.8, labelX: 94.8 },
  { label: "Tue", markX: 169.2, labelX: 173.2 },
  { label: "Wed", markX: 247.6, labelX: 251.6 },
  { label: "Thur", markX: 326, labelX: 330 },
  { label: "Fri", markX: 404.4, labelX: 408.4 },
  { label: "Sat", markX: 482.8, labelX: 486.8 },
  { label: "Sun", markX: 561.2, labelX: 565.2 },
] as const;

/** y = 16 + 148 * (1 - pct/100) — chart padTop/innerHeight. */
function yAt(pct: number) {
  return 16 + 148 * (1 - pct / 100);
}

/**
 * Independent zigzags with tight day-to-day moves (like real runs).
 * Bands stay separated; Your Brand starts Mon 42.3% and ends the week higher.
 * X positions match DAYS labelX.
 */
const CHATGPT = [
  [94.8, yAt(42.3)],
  [173.2, yAt(43.4)],
  [251.6, yAt(41.5)],
  [330, yAt(46.8)],
  [408.4, yAt(45.2)],
  [486.8, yAt(49.8)],
  [565.2, yAt(54.1)],
] as const;

const PERPLEXITY = [
  [94.8, yAt(58.5)],
  [173.2, yAt(54.2)],
  [251.6, yAt(57.8)],
  [330, yAt(55.6)],
  [408.4, yAt(58.9)],
  [486.8, yAt(56.8)],
  [565.2, yAt(59.6)],
] as const;

const GEMINI = [
  [94.8, yAt(87.2)],
  [173.2, yAt(84.1)],
  [251.6, yAt(84.5)],
  [330, yAt(87.6)],
  [408.4, yAt(86.8)],
  [486.8, yAt(85.2)],
  [565.2, yAt(86.9)],
] as const;

/** Per-day legend % (Mon → Sun). */
const RATES = [
  { chatgpt: 42.3, perplexity: 58.5, gemini: 87.2 },
  { chatgpt: 43.4, perplexity: 54.2, gemini: 84.1 },
  { chatgpt: 41.5, perplexity: 57.8, gemini: 84.5 },
  { chatgpt: 46.8, perplexity: 55.6, gemini: 87.6 },
  { chatgpt: 45.2, perplexity: 58.9, gemini: 86.8 },
  { chatgpt: 49.8, perplexity: 56.8, gemini: 85.2 },
  { chatgpt: 54.1, perplexity: 59.6, gemini: 86.9 },
] as const;

/** Animate active highlight Mon → Sun. */
const ACTIVE_SEQUENCE = [0, 1, 2, 3, 4, 5, 6] as const;
/** Mon → Tue is shorter; later day gaps are longer. */
const FIRST_STEP_MS = 2000;
const STEP_MS = 4000;
const DRAW_MS = 1000;

type PromptLabel = { name: string; on: boolean };

const PROMPT_LABEL_SETS: readonly (readonly PromptLabel[])[] = [
  [
    { name: "Your Brand", on: true },
    { name: "Product 1", on: false },
    { name: "Product 2", on: true },
  ],
  [
    { name: "Your Brand", on: true },
    { name: "Product 1", on: true },
    { name: "Product 2", on: false },
  ],
  [
    { name: "Your Brand", on: false },
    { name: "Product 1", on: true },
    { name: "Product 2", on: false },
  ],
  [
    { name: "Your Brand", on: true },
    { name: "Product 1", on: false },
    { name: "Product 2", on: false },
  ],
  [
    { name: "Your Brand", on: true },
    { name: "Product 1", on: true },
    { name: "Product 2", on: true },
  ],
  [
    { name: "Your Brand", on: false },
    { name: "Product 1", on: false },
    { name: "Product 2", on: true },
  ],
];

/** Same Prompt 1–3 titles each day; label results rotate. */
function promptsForDay(day: number) {
  return [0, 1, 2].map((slot) => ({
    title: `Prompt ${slot + 1}`,
    labels: PROMPT_LABEL_SETS[(day * 3 + slot) % PROMPT_LABEL_SETS.length],
  }));
}

const PROMPT_STAGGER_MS = 140;

function pathThrough(
  points: readonly (readonly [number, number])[],
  end: number,
) {
  return points
    .slice(0, end + 1)
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`)
    .join("");
}

function drawPath(
  el: SVGPathElement | null,
  animate: boolean,
  prevLengthRef: { current: number },
) {
  if (!el) return;
  const length = el.getTotalLength();
  el.style.transition = "none";
  if (!animate || length === 0) {
    el.style.strokeDasharray = "none";
    el.style.strokeDashoffset = "0";
    prevLengthRef.current = length;
    return;
  }
  // Only hide the newest segment (length - previous), then ease it in.
  const hidden = Math.max(0, length - prevLengthRef.current);
  el.style.strokeDasharray = `${length}`;
  el.style.strokeDashoffset = `${hidden}`;
  void el.getBoundingClientRect();
  el.style.transition = `stroke-dashoffset ${DRAW_MS}ms ease-in-out`;
  el.style.strokeDashoffset = "0";
  prevLengthRef.current = length;
}

/** Static visibility chart mock for the marketing feature visual. */
export function FeatureVisibilityMock() {
  const [step, setStep] = useState(0);
  const [animateDraw, setAnimateDraw] = useState(true);
  const activeDay = ACTIVE_SEQUENCE[step];
  const rates = RATES[activeDay];

  const chatgptRef = useRef<SVGPathElement>(null);
  const perplexityRef = useRef<SVGPathElement>(null);
  const geminiRef = useRef<SVGPathElement>(null);
  const chatgptLen = useRef(0);
  const perplexityLen = useRef(0);
  const geminiLen = useRef(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) {
      setStep(ACTIVE_SEQUENCE.length - 1);
      setAnimateDraw(false);
      return;
    }

    let current = 0;
    let timeoutId = 0;
    let cancelled = false;

    const schedule = () => {
      const delay = current === 0 ? FIRST_STEP_MS : STEP_MS;
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        current = (current + 1) % ACTIVE_SEQUENCE.length;
        // Snap when looping Sun → Mon so lines don't rewind.
        setAnimateDraw(current !== 0);
        setStep(current);
        schedule();
      }, delay);
    };
    schedule();

    const onChange = () => {
      if (reduced.matches) {
        cancelled = true;
        window.clearTimeout(timeoutId);
        setStep(ACTIVE_SEQUENCE.length - 1);
        setAnimateDraw(false);
      }
    };
    reduced.addEventListener("change", onChange);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      reduced.removeEventListener("change", onChange);
    };
  }, []);

  useEffect(() => {
    drawPath(chatgptRef.current, animateDraw, chatgptLen);
    drawPath(perplexityRef.current, animateDraw, perplexityLen);
    drawPath(geminiRef.current, animateDraw, geminiLen);
  }, [activeDay, animateDraw]);

  const gaugePct = rates.chatgpt;
  const cx = 160;
  const cy = 158;
  const r = 112;
  const stroke = 18;
  const labelR = r + 28;
  const trackLen = Math.PI * r;
  const fillLen = (Math.min(100, Math.max(0, gaugePct)) / 100) * trackLen;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const fillColor = gaugeFillColor(gaugePct);
  const gaugeTicks = [0, 20, 40, 60, 80, 100] as const;

  return (
    <>
      <div className={styles.featureVisualInner}>
        <div className={styles.featureChartCard}>
          <div className={styles.featureChartLegend}>
            <span className={styles.featureChartLegendItem}>
              <span className={styles.featureChartSwatchChatgpt} />
              <img
                alt=""
                width={12}
                height={12}
                className={styles.featureChartEngineLogo}
                src="/brands/openai.svg"
              />
              ChatGPT{" "}
              <span key={`cg-${activeDay}`} className={styles.featureChartRate}>
                {rates.chatgpt}%
              </span>
            </span>
            <span className={styles.featureChartLegendItem}>
              <span className={styles.featureChartSwatchPerplexity} />
              <img
                alt=""
                width={12}
                height={12}
                className={styles.featureChartEngineLogo}
                src="/brands/perplexity.svg"
              />
              Perplexity{" "}
              <span key={`px-${activeDay}`} className={styles.featureChartRate}>
                {rates.perplexity}%
              </span>
            </span>
            <span className={styles.featureChartLegendItem}>
              <span className={styles.featureChartSwatchGemini} />
              <img
                alt=""
                width={12}
                height={12}
                className={styles.featureChartEngineLogo}
                src="/brands/gemini.svg"
              />
              Gemini{" "}
              <span key={`gm-${activeDay}`} className={styles.featureChartRate}>
                {rates.gemini}%
              </span>
            </span>
          </div>
          <div className={styles.featureChartWrap}>
            <svg
              className={styles.featureChartSvg}
              viewBox="0 0 640 236"
              role="img"
              aria-label="Visibility across ChatGPT, Perplexity, and Gemini"
            >
              <g>
                <line
                  className={styles.featureChartGrid}
                  x1="36"
                  x2="624"
                  y1="164"
                  y2="164"
                />
                <text className={styles.featureChartAxis} x="0" y="168">
                  0
                </text>
              </g>
              <g>
                <line
                  className={styles.featureChartGrid}
                  x1="36"
                  x2="624"
                  y1="127"
                  y2="127"
                />
                <text className={styles.featureChartAxis} x="0" y="131">
                  25
                </text>
              </g>
              <g>
                <line
                  className={styles.featureChartGrid}
                  x1="36"
                  x2="624"
                  y1="90"
                  y2="90"
                />
                <text className={styles.featureChartAxis} x="0" y="94">
                  50
                </text>
              </g>
              <g>
                <line
                  className={styles.featureChartGrid}
                  x1="36"
                  x2="624"
                  y1="53"
                  y2="53"
                />
                <text className={styles.featureChartAxis} x="0" y="57">
                  75
                </text>
              </g>
              <g>
                <line
                  className={styles.featureChartGrid}
                  x1="36"
                  x2="624"
                  y1="16"
                  y2="16"
                />
                <text className={styles.featureChartAxis} x="0" y="20">
                  100
                </text>
              </g>
              {DAYS.map((day, i) =>
                i <= activeDay ? (
                  <rect
                    key={`mark-${day.label}`}
                    className={
                      i === activeDay
                        ? `${styles.featureChartRunMark} ${styles.featureChartRunMarkActive}`
                        : styles.featureChartRunMark
                    }
                    x={day.markX}
                    y="188"
                    width="8"
                    height="8"
                  />
                ) : null,
              )}
              <path
                ref={chatgptRef}
                className={styles.featureChartLineChatgpt}
                d={pathThrough(CHATGPT, activeDay)}
              />
              <path
                ref={perplexityRef}
                className={styles.featureChartLinePerplexity}
                d={pathThrough(PERPLEXITY, activeDay)}
              />
              <path
                ref={geminiRef}
                className={styles.featureChartLineGemini}
                d={pathThrough(GEMINI, activeDay)}
              />
              {CHATGPT.map(([x, y], i) =>
                i <= activeDay ? (
                  <circle
                    key={`cg-${i}`}
                    className={`${styles.featureChartDotChatgpt} ${styles.featureChartDotAppear} ${i === activeDay ? styles.featureChartDotActive : ""}`}
                    cx={x}
                    cy={y}
                    r={i === activeDay ? 5.5 : 4.5}
                  />
                ) : null,
              )}
              {PERPLEXITY.map(([x, y], i) =>
                i <= activeDay ? (
                  <circle
                    key={`px-${i}`}
                    className={`${styles.featureChartDotPerplexity} ${styles.featureChartDotAppear} ${i === activeDay ? styles.featureChartDotActive : ""}`}
                    cx={x}
                    cy={y}
                    r={i === activeDay ? 5.5 : 4.5}
                  />
                ) : null,
              )}
              {GEMINI.map(([x, y], i) =>
                i <= activeDay ? (
                  <circle
                    key={`gm-${i}`}
                    className={`${styles.featureChartDotGemini} ${styles.featureChartDotAppear} ${i === activeDay ? styles.featureChartDotActive : ""}`}
                    cx={x}
                    cy={y}
                    r={i === activeDay ? 5.5 : 4.5}
                  />
                ) : null,
              )}
              {DAYS.map((day, i) => (
                <text
                  key={`label-${day.label}`}
                  className={
                    i === activeDay
                      ? `${styles.featureChartAxis} ${styles.featureChartAxisActive}`
                      : styles.featureChartAxis
                  }
                  x={day.labelX}
                  y="220"
                  textAnchor="middle"
                >
                  {day.label}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </div>

      <div className={styles.featureVisualSplit}>
        <div className={styles.featureVisualInner}>
          <div className={styles.featureGaugeCard}>
            <div className={styles.featureGauge}>
              <svg
                className={styles.featureGaugeSvg}
                viewBox="0 0 320 186"
                role="img"
                aria-label={`Your Brand visibility ${gaugePct}%`}
              >
                <path
                  className={styles.featureGaugeTrack}
                  d={arc}
                  fill="none"
                  strokeWidth={stroke}
                  strokeLinecap="round"
                />
                <path
                  className={styles.featureGaugeFill}
                  d={arc}
                  fill="none"
                  stroke={fillColor}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={`${fillLen} ${trackLen}`}
                />
                {gaugeTicks.map((tick) => {
                  const tickAngle = Math.PI * (1 - tick / 100);
                  const x = cx + Math.cos(tickAngle) * labelR;
                  const y = cy - Math.sin(tickAngle) * labelR;
                  return (
                    <text
                      key={tick}
                      className={styles.featureGaugeTick}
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
              <div className={styles.featureGaugeCenter}>
                <p
                  key={`gauge-${activeDay}`}
                  className={styles.featureGaugeValue}
                >
                  {gaugePct}%
                </p>
              </div>
            </div>
            <div className={styles.featureGaugeLabels}>
              <span className={styles.featureGaugePill}>Your Brand</span>
              <span className={styles.featureGaugePill}>Product 1</span>
              <span className={styles.featureGaugePill}>Product 2</span>
            </div>
          </div>
        </div>
        <div className={styles.featureVisualInner}>
          <div className={styles.featurePromptList}>
            {promptsForDay(activeDay).map((card, i) => {
              const mentioned = card.labels.some((label) => label.on);
              return (
                <article
                  key={`${activeDay}-${card.title}`}
                  className={`${styles.featurePromptCard} ${styles.featurePromptCardEnter}`}
                  style={{ animationDelay: `${i * PROMPT_STAGGER_MS}ms` }}
                >
                  <div className={styles.featurePromptHead}>
                    <p className={styles.featurePromptTitle}>{card.title}</p>
                    {mentioned ? (
                      <span
                        className={styles.featureMentionedCheck}
                        aria-label="Mentioned"
                      >
                        <CheckMarkIcon size={11} withCircle={false} />
                      </span>
                    ) : null}
                  </div>
                  <p className={styles.featureAnswerToggle}>Answer</p>
                  <div className={styles.featureMentionBadges}>
                    {card.labels.map((label) => (
                      <span
                        key={label.name}
                        className={
                          label.on
                            ? styles.featureMentionOn
                            : styles.featureMentionOff
                        }
                      >
                        {label.name}
                      </span>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

const GAUGE_RED = [225, 29, 72] as const;
const GAUGE_YELLOW = [234, 179, 8] as const;
const GAUGE_GREEN = [22, 163, 74] as const;

function gaugeFillColor(percent: number): string {
  const t = Math.min(100, Math.max(0, percent)) / 100;
  const [from, to, local] =
    t <= 0.5
      ? [GAUGE_RED, GAUGE_YELLOW, t / 0.5]
      : [GAUGE_YELLOW, GAUGE_GREEN, (t - 0.5) / 0.5];
  const r = Math.round(from[0] + (to[0] - from[0]) * local);
  const g = Math.round(from[1] + (to[1] - from[1]) * local);
  const b = Math.round(from[2] + (to[2] - from[2]) * local);
  return `rgb(${r} ${g} ${b})`;
}
