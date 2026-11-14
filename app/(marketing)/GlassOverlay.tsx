"use client";

import { useEffect, useState, type RefObject } from "react";
import { Glass } from "figma-glass/react";
import styles from "./marketing.module.css";

/**
 * Figma Glass panel → figma-glass (%, → 0..1; px stay px).
 * Light −38° / 80%, Refraction 80, Depth 28, Dispersion 90, Frost 8, Splay 16
 * Fill: linear-gradient(90deg, #214E34 → #C2E812) @ 20% — via CSS (fill prop is solid only).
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
  mode: { webkit: "mirror" as const, gecko: "mirror" as const },
};

const OVERLAY_COLS = 2;
const OVERLAY_ROWS = 7;
const SLOT_COUNT = OVERLAY_COLS * OVERLAY_ROWS;

function pickSlots(): Set<number> {
  const count = 1 + Math.floor(Math.random() * 3); // 1..3
  const order = Array.from({ length: SLOT_COUNT }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return new Set(order.slice(0, count));
}

export function GlassOverlay({
  source,
}: {
  source: RefObject<HTMLElement | null>;
}) {
  const [active, setActive] = useState<Set<number> | null>(null);

  useEffect(() => {
    setActive(pickSlots());
  }, []);

  return (
    <div className={styles.sideGridOverlay}>
      {Array.from({ length: OVERLAY_COLS }, (_, col) => (
        <div key={col} className={styles.sideGridColCenter}>
          {Array.from({ length: OVERLAY_ROWS }, (_, row) => {
            const slot = col * OVERLAY_ROWS + row;
            if (!active?.has(slot)) {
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
              <Glass
                key={row}
                as="span"
                className={`${styles.sideGridCell} ${styles.sideGridGlassCell}`}
                source={source}
                {...FIGMA}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
