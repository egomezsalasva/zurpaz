"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { Glass } from "figma-glass/react";
import styles from "./marketing.module.css";

const COLS = 20;

/** Same Figma glass settings as the top-fold side-grid tiles. */
const FIGMA = {
  lightAngle: -38,
  lightIntensity: 0.8,
  refraction: 0.8,
  depth: 28,
  dispersion: 0.9,
  frost: 8,
  splay: 0.16,
  radius: 4,
  fill: "transparent",
  mode: {
    chromium: "mirror" as const,
    webkit: "mirror" as const,
    gecko: "mirror" as const,
  },
};

/** Dual sine idle motion (Helium GradientShimmer ratios). */
const WAVE = {
  speed: 0.42,
  stripePhase: 0.74,
  secondarySpeed: 0.26,
  secondaryStripePhase: 1.28,
  primaryAmplitude: 0.19,
  secondaryAmplitude: 0.055,
};

const IDLE_CENTER = 0.5;
const MIN_STOP = 0.14;
const MAX_STOP = 0.96;

function clamp(v: number, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

export function MarketingFooter() {
  const sourceRef = useRef<HTMLDivElement>(null);
  const colRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const cols = colRefs.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let phase = Math.random() * Math.PI * 2;
    let phase2 = -phase * 0.7;
    let last = 0;
    let raf = 0;
    let visible = true;

    const paint = (wavePhase: number, secondaryPhase: number) => {
      for (let i = 0; i < COLS; i++) {
        const el = cols[i];
        if (!el) continue;
        const primary = Math.sin(wavePhase - i * WAVE.stripePhase);
        const secondary = Math.sin(
          secondaryPhase + i * WAVE.secondaryStripePhase,
        );
        const wobble =
          primary * WAVE.primaryAmplitude + secondary * WAVE.secondaryAmplitude;
        const peak = clamp(IDLE_CENTER + wobble, MIN_STOP, MAX_STOP);
        el.style.setProperty("--peak", `${(peak * 100).toFixed(2)}%`);
      }
    };

    const tick = (now: number) => {
      const dt = last === 0 ? 0 : Math.min((now - last) / 1000, 0.064);
      last = now;
      if (!reduced.matches) {
        phase += WAVE.speed * dt;
        phase2 += WAVE.secondarySpeed * dt;
      }
      paint(phase, phase2);
      if (!reduced.matches && visible) raf = requestAnimationFrame(tick);
    };

    paint(phase, phase2);
    if (!reduced.matches) raf = requestAnimationFrame(tick);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible && !reduced.matches && raf === 0) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
      if (!visible && raf !== 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    const root = sourceRef.current;
    if (root) io.observe(root);

    const onMotion = () => {
      if (reduced.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
        paint(phase, phase2);
        return;
      }
      if (visible && raf === 0) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    reduced.addEventListener("change", onMotion);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      reduced.removeEventListener("change", onMotion);
    };
  }, []);

  return (
    <footer className={styles.footer}>
      {/* Source is the wave only; glass must be a sibling (same as top fold). */}
      <div ref={sourceRef} className={styles.footerSource}>
        <div className={styles.footerGrid} aria-hidden>
          {Array.from({ length: COLS }, (_, i) => (
            <div
              key={i}
              ref={(el) => {
                colRefs.current[i] = el;
              }}
              className={styles.footerCol}
            />
          ))}
        </div>
        <div className={styles.footerGrain} aria-hidden />
      </div>
      <Glass
        as="div"
        className={`${styles.footerGlass} ${styles.sideGridGlassCell}`}
        style={{ "--glass-fill-deg": "90deg" } as CSSProperties}
        source={sourceRef}
        {...FIGMA}
      >
        <span className={styles.footerEmail}>contact@zurpaz.com</span>
      </Glass>
    </footer>
  );
}
