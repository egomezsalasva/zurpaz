import type { Engine } from "@/lib/runs/run-fields";

export type CreditLedgerEntryType = "purchase" | "trial" | "debit";

export type CreditLedgerEntry = {
  id: string;
  entryType: CreditLedgerEntryType;
  amountUsd: number;
  runId: string | null;
  sampleId: string | null;
  engine: Engine | null;
  /** Model id used for this sample+engine debit, when known. */
  model: string | null;
  /** Distinct prompts charged in this sample+engine debit, when known. */
  promptCount: number | null;
  note: string | null;
  stripeVerified: boolean;
  createdAt: string;
};

export type CreditLedgerPage = {
  entries: CreditLedgerEntry[];
  total: number;
  hasMore: boolean;
};

export const CREDIT_LEDGER_PAGE_SIZE = 20;
