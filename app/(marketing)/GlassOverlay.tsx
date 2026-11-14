"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { Glass } from "figma-glass/react";
import styles from "./marketing.module.css";

/**
 * Figma Glass panel → figma-glass (%, → 0..1; px stay px).
 * Light −38° / 80%, Refraction 80, Depth 28, Dispersion 90, Frost 8, Splay 16
 * Fill: same gradient dirs as colored cells @ 20% — via CSS (fill prop is solid only).
 */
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
  // Chromium backdrop-filter treats transparent gaps as black; mirror matches Firefox.
  mode: {
    chromium: "mirror" as const,
    webkit: "mirror" as const,
    gecko: "mirror" as const,
  },
};

const OVERLAY_COLS = 2;
const OVERLAY_ROWS = 7;
const SLOT_COUNT = OVERLAY_COLS * OVERLAY_ROWS;
/** Same angles as the colored side-grid cells. */
const FILL_DEGS = [0, 45, 90, 135, 180, 225, 270, 315] as const;
/** Glass lags scroll slightly vs the colored grid. */
const PARALLAX = 0.12;

function randomFillDeg(): number {
  return FILL_DEGS[Math.floor(Math.random() * FILL_DEGS.length)];
}

function pickSlots(): Set<number> {
  const count = 1 + Math.floor(Math.random() * 3); // 1..3
  const order = Array.from({ length: SLOT_COUNT }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return new Set(order.slice(0, count));
}

function neighbors(slot: number, active: Set<number>): number[] {
  const col = Math.floor(slot / OVERLAY_ROWS);
  const row = slot % OVERLAY_ROWS;
  const out: number[] = [];
  for (const [c, r] of [
    [col - 1, row],
    [col + 1, row],
    [col, row - 1],
    [col, row + 1],
  ] as const) {
    if (c < 0 || c >= OVERLAY_COLS || r < 0 || r >= OVERLAY_ROWS) continue;
    const next = c * OVERLAY_ROWS + r;
    if (active.has(next)) out.push(next);
  }
  return out;
}

/** Connected glass groups share a direction so adjacent tiles don't clash. */
function assignDirections(active: Set<number>): Map<number, 1 | -1> {
  const dirs = new Map<number, 1 | -1>();
  const visited = new Set<number>();

  for (const start of active) {
    if (visited.has(start)) continue;
    const component: number[] = [];
    const stack = [start];
    while (stack.length) {
      const slot = stack.pop()!;
      if (visited.has(slot)) continue;
      visited.add(slot);
      component.push(slot);
      for (const n of neighbors(slot, active)) {
        if (!visited.has(n)) stack.push(n);
      }
    }
    const dir: 1 | -1 = Math.random() < 0.5 ? -1 : 1; // -1 up, +1 down
    for (const slot of component) dirs.set(slot, dir);
  }
  return dirs;
}

export function GlassOverlay({
  source,
}: {
  source: RefObject<HTMLElement | null>;
}) {
  const [active, setActive] = useState<Set<number> | null>(null);
  const [fillDegs, setFillDegs] = useState<Map<number, number>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const dirsRef = useRef<Map<number, 1 | -1>>(new Map());
  const cellRefs = useRef(new Map<number, HTMLElement>());
  const renderedRef = useRef(new Set<number>());
  const readyFiredRef = useRef(false);

  const reveal = () => {
    if (readyFiredRef.current) return;
    readyFiredRef.current = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setRevealed(true));
    });
  };

  useEffect(() => {
    const slots = pickSlots();
    dirsRef.current = assignDirections(slots);
    const fills = new Map<number, number>();
    for (const slot of slots) fills.set(slot, randomFillDeg());
    renderedRef.current = new Set();
    readyFiredRef.current = false;
    setRevealed(false);
    setFillDegs(fills);
    setActive(slots);
  }, []);

  const markRendered = (slot: number) => {
    if (readyFiredRef.current || !active) return;
    renderedRef.current.add(slot);
    if (renderedRef.current.size < active.size) return;
    reveal();
  };

  useEffect(() => {
    if (!active) return;

    const fallback = window.setTimeout(() => reveal(), 1500);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      readyFiredRef.current = true;
      setRevealed(true);
      return () => window.clearTimeout(fallback);
    }

    let frame = 0;
    const apply = () => {
      frame = 0;
      const scroll = window.scrollY * PARALLAX;
      for (const [slot, el] of cellRefs.current) {
        const dir = dirsRef.current.get(slot) ?? -1;
        el.style.transform = `translateY(${(scroll * dir).toFixed(2)}px)`;
      }
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      className={`${styles.sideGridOverlay}${
        revealed ? ` ${styles.sideGridOverlayReady}` : ""
      }`}
    >
      {Array.from({ length: OVERLAY_COLS }, (_, col) => (
        <div key={col} className={styles.sideGridColCenter}>
          {Array.from({ length: OVERLAY_ROWS }, (_, row) => {
            const slot = col * OVERLAY_ROWS + row;
            if (!active.has(slot)) {
              return (
                <span
                  key={row}
                  className={styles.sideGridCell}
                  aria-hidden
                  style={{ visibility: "hidden" }}
                />
              );
            }
            return (
              <span
                key={row}
                ref={(el) => {
                  if (el) cellRefs.current.set(slot, el);
                  else cellRefs.current.delete(slot);
                }}
                className={styles.sideGridGlassParallax}
              >
                <Glass
                  as="span"
                  className={`${styles.sideGridCell} ${styles.sideGridGlassCell}`}
                  style={
                    {
                      "--glass-fill-deg": `${fillDegs.get(slot) ?? 90}deg`,
                    } as CSSProperties
                  }
                  source={source}
                  onRender={() => markRendered(slot)}
                  {...FIGMA}
                />
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
