import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingWizard } from "@/features/onboarding/OnboardingWizard";
import styles from "@/features/onboarding/onboarding.module.css";
import { PageLoading } from "@/features/shared/PageLoading";
import { isOnboardingComplete } from "@/lib/workspace/onboarding";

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
