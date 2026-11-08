import { Suspense } from "react";
import { HomeActions } from "./home-actions";
import styles from "./marketing.module.css";

export default function MarketingHome() {
  return (
    <section className={styles.fold} aria-label="Zurpaz">
      <div className={styles.atmosphere} aria-hidden />
      <div className={styles.content}>
        <p className={styles.brand}>Zurpaz</p>
        <p className={styles.line}>
          See how often ChatGPT, Perplexity, and Gemini name your brand.
        </p>
        <Suspense fallback={<HomeActionsFallback />}>
          <HomeActions />
        </Suspense>
      </div>
    </section>
  );
}

function HomeActionsFallback() {
  return (
    <div className={styles.actions}>
      <a className={styles.primary} href="/sign-up">
        Get started
      </a>
      <a className={styles.secondary} href="/sign-in">
        Sign in
      </a>
    </div>
  );
}
