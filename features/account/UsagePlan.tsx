"use client";

import { useCredits } from "@/app/credits-provider";
import account from "@/features/account/account.module.css";
import {
  scheduleLabel,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import type { CreditLedgerEntry } from "@/lib/credit-ledger";
import { formatCredit } from "@/lib/cost";
import styles from "@/app/page.module.css";

export function UsagePlan({
  activePromptCount,
  cadence,
  ledgerEntries,
}: {
  activePromptCount: number;
  cadence: ScheduleCadence;
  ledgerEntries: CreditLedgerEntry[];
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

      <section className={styles.tagSection}>
        <h2>Credit history</h2>
        {ledgerEntries.length === 0 ? (
          <p className={account.statHint}>No credit activity yet.</p>
        ) : (
          <ul className={account.ledgerList}>
            {ledgerEntries.map((entry) => (
              <li key={entry.id} className={account.ledgerRow}>
                <span className={account.ledgerType}>
                  {ledgerLabel(entry.entryType)}
                </span>
                <span className={account.ledgerAmount}>
                  {entry.entryType === "debit" ? "−" : "+"}
                  {formatCredit(entry.amountUsd)}
                </span>
                <span className={account.ledgerWhen}>
                  {formatLedgerWhen(entry.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ledgerLabel(entryType: CreditLedgerEntry["entryType"]): string {
  if (entryType === "purchase") return "Purchase";
  if (entryType === "trial") return "Trial";
  return "Run charge";
}

function formatLedgerWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
