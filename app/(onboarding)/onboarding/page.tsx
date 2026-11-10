import { Suspense } from "react";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/features/onboarding/OnboardingWizard";
import { PageLoading } from "@/features/shared/PageLoading";
import { isOnboardingComplete } from "@/lib/onboarding";
import styles from "@/features/onboarding/onboarding.module.css";

/** Completeness check hits the filesystem per request (`connection()`). */
export const instant = false;

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <main className={styles.frame}>
          <PageLoading />
        </main>
      }
    >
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
