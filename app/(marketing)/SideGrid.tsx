"use client";

import { useEffect, useRef, useState } from "react";
import { GlassOverlay } from "./GlassOverlay";
import styles from "./marketing.module.css";

/** Left: far-right col is 4 slots. Right: far-left col is 4 slots. */
const COLUMN_COUNTS = {
  left: [8, 7, 4],
  right: [4, 7, 8],
} as const;

const CELL_TONES = [
  { className: styles.sideGridCellDown, deg: 180 },
  { className: styles.sideGridCellRight, deg: 90 },
  { className: styles.sideGridCellUp, deg: 0 },
  { className: styles.sideGridCellLeft, deg: 270 },
  { className: styles.sideGridCellDiagNe, deg: 45 },
  { className: styles.sideGridCellDiagNw, deg: 135 },
  { className: styles.sideGridCellDiagSw, deg: 225 },
  { className: styles.sideGridCellDiagSe, deg: 315 },
] as const;

const BRANDS = ["openai", "perplexity", "gemini"] as const;
type Brand = (typeof BRANDS)[number];

type Tone = (typeof CELL_TONES)[number];

type CellSlot = {
  tone: Tone;
  visible: boolean;
  brand?: Brand;
  /** Random visibility % shown under brand logos. */
  rate?: number;
};

function randomTone(): Tone {
  return CELL_TONES[Math.floor(Math.random() * CELL_TONES.length)];
}

/** Keep `slots` positions; randomly show `minShow`–`maxShow` of them. */
function pickVisibility(
  slots: number,
  minShow: number,
  maxShow: number,
): boolean[] {
  const showCount =
    minShow + Math.floor(Math.random() * (maxShow - minShow + 1));
  const order = Array.from({ length: slots }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const visible = new Set(order.slice(0, showCount));
  return order.map((_, i) => visible.has(i));
}

function buildCells(side: "left" | "right"): CellSlot[][] {
  const counts = COLUMN_COUNTS[side];
  const visibility = counts.map((count) => {
    if (count === 4) return pickVisibility(4, 1, 4);
    if (count === 7) return pickVisibility(7, 2, 5);
    return pickVisibility(8, 4, 7);
  });

  return counts.map((count, col) =>
    Array.from({ length: count }, (_, row) => ({
      tone: randomTone(),
      visible: visibility[col][row],
    })),
  );
}

/** Put OpenAI / Perplexity / Gemini on 1–2 random visible solid cells each. */
function assignBrands(left: CellSlot[][], right: CellSlot[][]) {
  const picks: { grid: CellSlot[][]; col: number; row: number }[] = [];
  for (const grid of [left, right]) {
    grid.forEach((column, col) => {
      column.forEach((cell, row) => {
        if (cell.visible) picks.push({ grid, col, row });
      });
    });
  }
  for (let i = picks.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }

  const placements: Brand[] = [];
  for (const brand of BRANDS) {
    const count = 1 + Math.floor(Math.random() * 2); // 1 or 2
    for (let n = 0; n < count; n++) placements.push(brand);
  }
  for (let i = placements.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [placements[i], placements[j]] = [placements[j], placements[i]];
  }

  placements.forEach((brand, i) => {
    const pick = picks[i];
    if (!pick) return;
    const cell = pick.grid[pick.col][pick.row];
    cell.brand = brand;
    cell.rate = 12 + Math.floor(Math.random() * 87); // 12–98%
  });
}

export function SideGrids() {
  const [grids, setGrids] = useState<{
    left: CellSlot[][];
    right: CellSlot[][];
  } | null>(null);

  useEffect(() => {
    const left = buildCells("left");
    const right = buildCells("right");
    assignBrands(left, right);
    setGrids({ left, right });
  }, []);

  return (
    <>
      <SideGrid side="left" cells={grids?.left ?? null} />
      <SideGrid side="right" cells={grids?.right ?? null} />
    </>
  );
}

function SideGrid({
  side,
  cells,
}: {
  side: "left" | "right";
  cells: CellSlot[][] | null;
}) {
  const sourceRef = useRef<HTMLDivElement>(null);
  const counts = COLUMN_COUNTS[side];

  return (
    <div
      className={
        side === "left" ? styles.sideGridDockLeft : styles.sideGridDockRight
      }
      aria-hidden
    >
      <div
        className={`${styles.sideGridStack}${
          cells ? ` ${styles.sideGridStackReady}` : ""
        }`}
      >
        {cells ? (
          <>
            <div
              ref={sourceRef}
              className={styles.sideGrid}
              data-side-grid-base={side}
            >
              {counts.map((count, col) => (
                <div
                  key={col}
                  className={
                    count < 8 ? styles.sideGridColCenter : styles.sideGridCol
                  }
                >
                  {Array.from({ length: count }, (_, row) => {
                    const cell = cells[col][row];
                    if (!cell.visible) {
                      return (
                        <span
                          key={row}
                          className={styles.sideGridCell}
                          style={{ visibility: "hidden" }}
                        />
                      );
                    }
                    return (
                      <span
                        key={row}
                        data-side-cell
                        data-tone={cell.tone.deg}
                        className={`${styles.sideGridCell} ${cell.tone.className}`}
                      >
                        {cell.brand ? (
                          <span className={styles.sideGridBrandStack}>
                            <img
                              src={`/brands/${cell.brand}.svg`}
                              alt=""
                              className={styles.sideGridBrand}
                              draggable={false}
                            />
                            <span className={styles.sideGridBrandRate}>
                              {cell.rate}%
                            </span>
                          </span>
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
            <GlassOverlay source={sourceRef} />
          </>
        ) : null}
      </div>
    </div>
  );
}
