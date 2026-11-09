import { Suspense } from "react";
import { SignInButton } from "@/app/sign-in-button";
import { ZurpazLogo } from "@/features/shared/icons/ZurpazLogo";
import { HomeActions } from "./home-actions";
import styles from "./marketing.module.css";

export default function MarketingHome() {
  return (
    <section className={styles.fold} aria-label="Zurpaz">
      <div className={styles.atmosphere} aria-hidden />
      <div className={styles.content}>
        <div className={styles.brandRow}>
          <ZurpazLogo size={42} />
          <p className={styles.brand}>Zurpaz</p>
        </div>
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
      <SignInButton className={styles.primary}>Sign In</SignInButton>
    </div>
  );
}
