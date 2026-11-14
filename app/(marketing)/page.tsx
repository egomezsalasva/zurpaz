import { Suspense } from "react";
import { ZurpazWordmark } from "@/features/shared/icons/ZurpazWordmark";
import { GlassOverlay } from "./GlassOverlay";
import { HomeActions } from "./home-actions";
import styles from "./marketing.module.css";

const COLUMN_COUNTS = [8, 7, 8] as const;
const CELL_TONES = [
  { className: styles.sideGridCellDown, deg: 180 },
  { className: styles.sideGridCellRight, deg: 90 },
  { className: styles.sideGridCellUp, deg: 0 },
  { className: styles.sideGridCellLeft, deg: 270 },
  { className: styles.sideGridCellDiagNe, deg: 45 },
  { className: styles.sideGridCellDiagNw, deg: 135 },
] as const;

export default function MarketingHome() {
  return (
    <section className={styles.fold} aria-label="Zurpaz">
      <div className={styles.atmosphere} aria-hidden />
      <SideGrid side="left" />
      <SideGrid side="right" />
      <div className={styles.content}>
        <div className={styles.wordmarkLabel}>
          <ZurpazWordmark className={styles.wordmark} />
          <span className={styles.srOnly}>Zurpaz</span>
        </div>
        <h1 className={styles.heading}>Brand Visibility Across AI Engines</h1>
        <p className={styles.description}>
          Track brand visibility & competitors. Find out how to improve.
        </p>
        {/* Stable animated shell so Suspense swaps don't replay riseIn. */}
        <div className={styles.actions}>
          <Suspense fallback={<HomeActionsFallback />}>
            <HomeActions />
          </Suspense>
        </div>
      </div>
    </section>
  );
}

function SideGrid({ side }: { side: "left" | "right" }) {
  return (
    <div
      className={
        side === "left" ? styles.sideGridDockLeft : styles.sideGridDockRight
      }
      aria-hidden
    >
      <div className={styles.sideGridStack}>
        <div className={styles.sideGrid} data-side-grid-base>
          {COLUMN_COUNTS.map((count, col) => (
            <div
              key={col}
              className={
                count === 7 ? styles.sideGridColCenter : styles.sideGridCol
              }
            >
              {Array.from({ length: count }, (_, row) => {
                const tone = CELL_TONES[(row * 2 + col) % CELL_TONES.length];
                return (
                  <span
                    key={row}
                    data-side-cell
                    data-tone={tone.deg}
                    className={`${styles.sideGridCell} ${tone.className}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
        <GlassOverlay className={styles.sideGridGlass} />
      </div>
    </div>
  );
}

function HomeActionsFallback() {
  return (
    <span className={styles.actionsCtaSkeleton} aria-hidden>
      Open Dashboard
    </span>
  );
}
