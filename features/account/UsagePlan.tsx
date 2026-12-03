"use client";

import { useCredits } from "@/app/credits-provider";
import { scheduleLabel } from "@/features/shared/schedule/schedule";
import type { ScheduleCadence } from "@/features/shared/schedule/schedule";
import { formatCredit } from "@/lib/cost";
import styles from "@/app/page.module.css";
import account from "@/features/account/account.module.css";

export function UsagePlan({
  activePromptCount,
  cadence,
}: {
  activePromptCount: number;
  cadence: ScheduleCadence;
}) {
  const { credits } = useCredits();

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Credits are spent when visibility runs complete. Use{" "}
        <strong>Get credit</strong> in the top bar to add more.
      </p>

      <section className={styles.tagSection}>
        <h2>Balance</h2>
        <p className={account.statValue}>
          {formatCredit(credits.balanceUsd)} left
        </p>
        <p className={account.statHint}>
          {credits.startingBalanceUsd > 0
            ? `First credit added ${formatCredit(credits.startingBalanceUsd)}`
            : "New workspaces start at $0. Use Get credit to top up."}
        </p>
      </section>

      <section className={styles.tagSection}>
        <h2>Visibility plan</h2>
        <p className={account.statValue}>
          Running {scheduleLabel(cadence).toLowerCase()}
        </p>
        <p className={account.statHint}>
          {activePromptCount} active prompt
          {activePromptCount === 1 ? "" : "s"} × 3 models
        </p>
      </section>
    </div>
  );
}
