import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { UsagePlan } from "@/features/account/UsagePlan";
import { PageLoading } from "@/features/shared/PageLoading";
import { listCreditLedgerEntries } from "@/lib/credits/credit-ledger";
import { readPrompts } from "@/lib/prompts/prompts";
import { readVisibilitySchedule } from "@/lib/visibility/visibility-schedule";

export default function AccountUsagePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <UsageContent />
    </Suspense>
  );
}

async function UsageContent() {
  try {
    const [prompts, schedule, ledgerEntries] = await Promise.all([
      readPrompts(),
      readVisibilitySchedule(),
      listCreditLedgerEntries({ limit: 50 }),
    ]);
    const activePromptCount = prompts.filter((prompt) => prompt.active).length;
    return (
      <UsagePlan
        activePromptCount={activePromptCount}
        cadence={schedule.cadence}
        ledgerEntries={ledgerEntries}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
