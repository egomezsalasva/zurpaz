import { Suspense } from "react";
import { ZurpazWordmark } from "@/features/shared/icons/ZurpazWordmark";
import { SideGrid } from "./SideGrid";
import { HomeActions } from "./home-actions";
import styles from "./marketing.module.css";

export default function MarketingHome() {
  return (
    <>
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
      {/* Temporary scroll room for glass parallax tuning. */}
      <div className={styles.scrollPad} aria-hidden />
    </>
  );
}

function HomeActionsFallback() {
  return (
    <span className={styles.actionsCtaSkeleton} aria-hidden>
      Open Dashboard
    </span>
  );
}
