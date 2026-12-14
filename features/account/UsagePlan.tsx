"use client";

import { useState } from "react";
import { useCredits } from "@/app/shell/credits-provider";
import account from "@/features/account/account.module.css";
import settings from "@/features/settings/settings.module.css";
import {
  type ScheduleCadence,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";
import { formatCredit } from "@/lib/cost";
import {
  CREDIT_LEDGER_PAGE_SIZE,
  type CreditLedgerEntry,
} from "@/lib/credits/credit-ledger-fields";
import type { UsageMonthStats } from "@/lib/credits/usage-month";
import { ENGINE_MODELS } from "@/lib/models";
import { engineLabel, isEngine } from "@/lib/runs/run-fields";

export function UsagePlan({
  activePromptCount,
  cadence,
  monthStats,
  initialLedger,
}: {
  activePromptCount: number;
  cadence: ScheduleCadence;
  monthStats: UsageMonthStats;
  initialLedger: {
    entries: CreditLedgerEntry[];
    total: number;
    hasMore: boolean;
  };
}) {
  const { credits } = useCredits();
  const [ledgerEntries, setLedgerEntries] = useState(initialLedger.entries);
  const [total, setTotal] = useState(initialLedger.total);
  const [pageIndex, setPageIndex] = useState(0);
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadError, setLoadError] = useState("");

  const pageCount = Math.max(1, Math.ceil(total / CREDIT_LEDGER_PAGE_SIZE));
  const showPagination = total > CREDIT_LEDGER_PAGE_SIZE;

  async function goToPage(nextPage: number) {
    if (loadingPage || nextPage < 0 || nextPage >= pageCount) return;
    if (nextPage === pageIndex) return;
    setLoadingPage(true);
    setLoadError("");
    try {
      const response = await fetch(
        `/api/credits/ledger?limit=${CREDIT_LEDGER_PAGE_SIZE}&offset=${nextPage * CREDIT_LEDGER_PAGE_SIZE}`,
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(readError(payload));
      }
      const page = readLedgerPage(payload);
      if (!page) {
        throw new Error("Could not load credit history.");
      }
      setLedgerEntries(page.entries);
      setTotal(page.total);
      setPageIndex(nextPage);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Could not load credit history.",
      );
    } finally {
      setLoadingPage(false);
    }
  }

  return (
    <div className={settings.brandStack}>
      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Plan</h2>
          <p className={settings.cardCopy}>
            Credit balance, schedule, active prompts, and models.
          </p>
        </div>
        <div className={settings.cardBody}>
          <div className={settings.nestedCardStack}>
            <article className={settings.nestedCard}>
              <div className={settings.modelCardHeader}>
                <div>
                  <p className={account.statLabel}>Balance</p>
                  <p className={account.statValue}>
                    {formatCredit(credits.balanceUsd)} left
                  </p>
                  {credits.balanceUsd <= 0 ? (
                    <p className={account.statHint}>
                      Use Get credit in the top bar to top up.
                    </p>
                  ) : null}
                </div>
              </div>
            </article>
            <article className={settings.nestedCard}>
              <div className={settings.modelCardHeader}>
                <div className={account.monthBlock}>
                  <div>
                    <p className={account.statLabel}>Schedule</p>
                    <p className={account.statValue}>
                      {scheduleLabel(cadence)}
                    </p>
                    <p className={account.statHint}>
                      {activePromptCount} active prompt
                      {activePromptCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <ul className={account.engineList}>
                    {ENGINE_MODELS.map((engine) => (
                      <li key={engine.engine} className={account.engineRow}>
                        <span className={account.engineLabel}>
                          {engine.label}
                        </span>
                        <span className={account.engineModel}>
                          {engine.model}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>{monthStats.monthLabel}</h2>
          <p className={settings.cardCopy}>
            Visibility runs, prompts, recommendations, and sources so far.
          </p>
        </div>
        <div className={settings.cardBody}>
          <div className={account.monthBlock}>
            <div className={account.monthStats}>
              <div>
                <p className={account.monthStatValue}>{monthStats.runCount}</p>
                <p className={account.monthStatLabel}>
                  {monthStats.runCount === 1 ? "Run" : "Runs"}
                </p>
              </div>
              <div>
                <p className={account.monthStatValue}>
                  {monthStats.promptCount}
                </p>
                <p className={account.monthStatLabel}>
                  {monthStats.promptCount === 1 ? "Prompt" : "Prompts"}
                </p>
              </div>
              <div>
                <p className={account.monthStatValue}>
                  {monthStats.recommendationCount}
                </p>
                <p className={account.monthStatLabel}>
                  {monthStats.recommendationCount === 1
                    ? "Recommendation"
                    : "Recommendations"}
                </p>
              </div>
              <div>
                <p className={account.monthStatValue}>
                  {monthStats.sourceCount}
                </p>
                <p className={account.monthStatLabel}>
                  {monthStats.sourceCount === 1 ? "Source" : "Sources"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className={settings.card}>
        <div className={settings.cardHeader}>
          <h2 className={settings.cardTitle}>Credit history</h2>
          <p className={settings.cardCopy}>
            Purchases, trial credit, and model charges for each visibility run.
          </p>
        </div>
        <div className={settings.cardBody}>
          {ledgerEntries.length === 0 ? (
            <p className={settings.cardEmpty}>No credit activity yet.</p>
          ) : (
            <ul className={account.ledgerList}>
              {ledgerEntries.map((entry) => {
                const model =
                  entry.entryType === "debit" && entry.model?.trim()
                    ? entry.model.trim()
                    : null;
                return (
                  <li key={entry.id} className={account.ledgerRow}>
                    <span className={account.ledgerType}>
                      <span className={account.ledgerTypePrimary}>
                        {ledgerTitle(entry)}
                      </span>
                      {model ? (
                        <span className={account.ledgerTypeMuted}>
                          {" "}
                          · {model}
                        </span>
                      ) : null}
                      <span className={account.ledgerTypeMuted}>
                        {" "}
                        · {formatLedgerWhen(entry.createdAt)}
                      </span>
                    </span>
                    <span
                      className={
                        entry.entryType === "debit"
                          ? account.ledgerAmountDebit
                          : account.ledgerAmountCredit
                      }
                    >
                      {entry.entryType === "debit" ? "−" : "+"}
                      {formatCredit(entry.amountUsd)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {loadError ? (
            <p className={settings.cardFooterError}>{loadError}</p>
          ) : null}
          {showPagination ? (
            <div className={account.pagination}>
              <button
                type="button"
                className={account.pageButton}
                disabled={loadingPage || pageIndex === 0}
                aria-label="Previous page"
                onClick={() => void goToPage(pageIndex - 1)}
              >
                ‹
              </button>
              {pageItems(pageIndex, pageCount).map((item) =>
                typeof item === "string" ? (
                  <span key={item} className={account.pageEllipsis} aria-hidden>
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className={
                      item === pageIndex
                        ? `${account.pageButton} ${account.pageButtonActive}`
                        : account.pageButton
                    }
                    disabled={loadingPage}
                    aria-current={item === pageIndex ? "page" : undefined}
                    onClick={() => void goToPage(item)}
                  >
                    {item + 1}
                  </button>
                ),
              )}
              <button
                type="button"
                className={account.pageButton}
                disabled={loadingPage || pageIndex >= pageCount - 1}
                aria-label="Next page"
                onClick={() => void goToPage(pageIndex + 1)}
              >
                ›
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function ledgerTitle(entry: CreditLedgerEntry): string {
  if (entry.entryType === "purchase") return "Purchase";
  if (entry.entryType === "trial") return "Trial credit";
  if (entry.engine) return `${engineLabel(entry.engine)} run`;
  return "Visibility run";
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

function pageItems(
  current: number,
  pageCount: number,
): Array<number | "ellipsis-before" | "ellipsis-after"> {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index);
  }

  const items: Array<number | "ellipsis-before" | "ellipsis-after"> = [0];
  const start = Math.max(1, current - 1);
  const end = Math.min(pageCount - 2, current + 1);

  if (start > 1) items.push("ellipsis-before");
  for (let page = start; page <= end; page += 1) {
    items.push(page);
  }
  if (end < pageCount - 2) items.push("ellipsis-after");
  items.push(pageCount - 1);
  return items;
}

function readLedgerPage(payload: unknown): {
  entries: CreditLedgerEntry[];
  total: number;
  hasMore: boolean;
} | null {
  if (typeof payload !== "object" || payload === null) return null;
  const record = payload as Record<string, unknown>;
  if (
    !Array.isArray(record.entries) ||
    typeof record.total !== "number" ||
    !Number.isFinite(record.total) ||
    record.total < 0 ||
    typeof record.hasMore !== "boolean"
  ) {
    return null;
  }
  const entries: CreditLedgerEntry[] = [];
  for (const item of record.entries) {
    const entry = readLedgerEntry(item);
    if (!entry) return null;
    entries.push(entry);
  }
  return {
    entries,
    total: Math.floor(record.total),
    hasMore: record.hasMore,
  };
}

function readLedgerEntry(value: unknown): CreditLedgerEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== "string" ||
    (record.entryType !== "purchase" &&
      record.entryType !== "trial" &&
      record.entryType !== "debit") ||
    typeof record.amountUsd !== "number" ||
    !Number.isFinite(record.amountUsd) ||
    typeof record.createdAt !== "string"
  ) {
    return null;
  }
  const promptCount =
    typeof record.promptCount === "number" &&
    Number.isFinite(record.promptCount) &&
    record.promptCount >= 0
      ? Math.floor(record.promptCount)
      : null;
  return {
    id: record.id,
    entryType: record.entryType,
    amountUsd: record.amountUsd,
    runId: typeof record.runId === "string" ? record.runId : null,
    sampleId: typeof record.sampleId === "string" ? record.sampleId : null,
    engine:
      typeof record.engine === "string" && isEngine(record.engine)
        ? record.engine
        : null,
    model: typeof record.model === "string" ? record.model : null,
    promptCount,
    note: typeof record.note === "string" ? record.note : null,
    stripeVerified: record.stripeVerified === true,
    createdAt: record.createdAt,
  };
}

function readError(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error
  ) {
    return payload.error;
  }
  return "Could not load credit history.";
}
