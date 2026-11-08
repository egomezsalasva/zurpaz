import { Suspense } from "react";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/features/onboarding/OnboardingWizard";
import { isOnboardingComplete } from "@/lib/onboarding";
import styles from "@/features/onboarding/onboarding.module.css";

/** Completeness check hits the filesystem per request (`connection()`). */
export const instant = false;

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingLoading />}>
      <OnboardingGate />
    </Suspense>
  );
}

async function OnboardingGate() {
  if (await isOnboardingComplete()) {
    redirect("/dashboard/visibility");
  }

  return <OnboardingWizard />;
}

function OnboardingLoading() {
  return (
    <main className={styles.frame}>
      <p className={styles.brand}>Zurpaz</p>
      <h1 className={styles.title}>Set up your workspace</h1>
      <p className={styles.copy}>Loading…</p>
    </main>
  );
}
