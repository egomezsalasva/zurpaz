import { Suspense } from "react";
import { ZurpazWordmark } from "@/features/shared/icons/ZurpazWordmark";
// import { FeatureVisibilityMock } from "./FeatureVisibilityMock";
import { SideGrids } from "./SideGrid";
import { HomeActions } from "./home-actions";
import styles from "./marketing.module.css";

export default function MarketingHome() {
  return (
    <>
      <section className={styles.fold} aria-label="Zurpaz">
        <div className={styles.atmosphere} aria-hidden />
        <SideGrids />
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
      {/*
      <section className={styles.featureSection} aria-label="Brand Visibility">
        <div
          className={`${styles.featureContainer} ${styles.featureContainerReverse}`}
        >
          <div className={styles.featureCopy}>
            <h2 className={styles.featureTitle}>
              Find Out How Much Visibility Your Brand Has
            </h2>
            <p className={styles.featureDescription}>
              See how often AI engines mention you versus competitors, and where
              you show up across ChatGPT, Perplexity, and Gemini.
            </p>
          </div>
          <div className={`${styles.featureVisual} ${styles.featureVisualPad}`}>
            <FeatureVisibilityMock />
          </div>
        </div>
      </section>
      <section className={styles.featureSection} aria-label="Competitors">
        <div className={styles.featureContainer}>
          <div className={styles.featureVisual} aria-hidden />
          <div className={styles.featureCopy}>
            <h2 className={styles.featureTitle}>
              Keep a Close Eye on Competitors
            </h2>
            <p className={styles.featureDescription}>
              Compare share of voice over time and spot when rivals gain ground
              in AI answers.
            </p>
          </div>
        </div>
      </section>
      <section className={styles.featureSection} aria-label="Improvement Plan">
        <div
          className={`${styles.featureContainer} ${styles.featureContainerReverse}`}
        >
          <div className={styles.featureCopy}>
            <h2 className={styles.featureTitle}>
              An Improvement Plan Ready For You
            </h2>
            <p className={styles.featureDescription}>
              Get clear recommendations on what to fix next so AI engines
              mention your brand more often.
            </p>
            <p className={styles.featureDescription}>
              See the outside sources AI engines rely on: ranking sites, blogs,
              and more, so you can show up where your competitors already do.
            </p>
          </div>
          <div className={styles.featureVisual} aria-hidden />
        </div>
      </section>
      <section className={styles.featureSection} aria-label="Workflow">
        <div className={styles.featureContainer}>
          <div className={styles.featureVisual} aria-hidden />
          <div className={styles.featureCopy}>
            <h2 className={styles.featureTitle}>Integrate To Your Workflow</h2>
            <p className={styles.featureDescription}>
              Push findings into the tools you already use so visibility work
              fits alongside the rest of your day.
            </p>
          </div>
        </div>
      </section>
      */}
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
