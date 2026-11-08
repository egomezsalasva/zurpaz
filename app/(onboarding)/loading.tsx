import styles from "@/features/onboarding/onboarding.module.css";

export default function OnboardingLoading() {
  return (
    <main className={styles.frame}>
      <p className={styles.brand}>Zurpaz</p>
      <h1 className={styles.title}>Set up your workspace</h1>
      <p className={styles.copy}>Loading…</p>
    </main>
  );
}
