import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { UsagePlan } from "@/features/account/UsagePlan";
import { PageLoading } from "@/features/shared/PageLoading";
import {
  CREDIT_LEDGER_PAGE_SIZE,
  listCreditLedgerEntries,
} from "@/lib/credits/credit-ledger";
import { readUsageMonthStats } from "@/lib/credits/usage-month";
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
    const [prompts, schedule, ledger, monthStats] = await Promise.all([
      readPrompts(),
      readVisibilitySchedule(),
      listCreditLedgerEntries({ limit: CREDIT_LEDGER_PAGE_SIZE }),
      readUsageMonthStats(),
    ]);
    const activePromptCount = prompts.filter((prompt) => prompt.active).length;
    return (
      <UsagePlan
        activePromptCount={activePromptCount}
        cadence={schedule.cadence}
        monthStats={monthStats}
        initialLedger={ledger}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
