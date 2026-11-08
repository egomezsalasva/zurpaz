import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isOnboardingComplete } from "@/lib/onboarding";
import styles from "../onboarding.module.css";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingPlaceholder />}>
      <OnboardingGate />
    </Suspense>
  );
}

async function OnboardingGate() {
  if (await isOnboardingComplete()) {
    redirect("/dashboard/visibility");
  }

  return <OnboardingPlaceholder />;
}

function OnboardingPlaceholder() {
  return (
    <main className={styles.frame}>
      <p className={styles.brand}>Zurpaz</p>
      <h1 className={styles.title}>Set up your workspace</h1>
      <p className={styles.copy}>
        Initial setup is next. For now you&apos;ve signed in successfully — the
        guided onboarding steps land in the following chunk.
      </p>
    </main>
  );
}
