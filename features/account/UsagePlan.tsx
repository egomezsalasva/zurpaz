"use client";

import styles from "@/app/shell/app-chrome.module.css";
import { useCredits } from "@/app/shell/credits-provider";
import account from "@/features/account/account.module.css";
import {
  type ScheduleCadence,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";
import { formatCredit } from "@/lib/cost";
import type { CreditLedgerEntry } from "@/lib/credits/credit-ledger";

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
        {credits.balanceUsd <= 0 ? (
          <p className={account.statHint}>
            Use Get credit in the top bar to top up.
          </p>
        ) : null}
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
