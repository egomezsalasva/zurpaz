import { Suspense } from "react";
import { UsagePlan } from "@/features/account/UsagePlan";
import { PageLoading } from "@/features/shared/PageLoading";
import { readPrompts } from "@/lib/prompts";
import { readVisibilitySchedule } from "@/lib/visibility-schedule";
import styles from "@/app/page.module.css";

export default function AccountUsagePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <UsageContent />
    </Suspense>
  );
}

async function UsageContent() {
  try {
    const [prompts, schedule] = await Promise.all([
      readPrompts(),
      readVisibilitySchedule(),
    ]);
    const activePromptCount = prompts.filter((prompt) => prompt.active).length;
    return (
      <UsagePlan
        activePromptCount={activePromptCount}
        cadence={schedule.cadence}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
