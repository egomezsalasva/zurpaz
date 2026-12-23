import { eq } from "drizzle-orm";
import { chargeUsd, roundUsd } from "@/lib/cost";
import type { Credits } from "@/lib/credits/credit-fields";
import { verifyTrialGrantSignature } from "@/lib/credits/trial-credit-signature";
import { type Db, getDb } from "@/lib/db";
import type { getAdminDb } from "@/lib/db/admin";
import {
  creditLedger,
  runs,
  type Workspace,
  workspaces,
} from "@/lib/db/schema";

export type SpendableBudget = {
  verifiedPurchasesUsd: number;
  trialUsd: number;
  debitUsd: number;
  runChargeUsd: number;
  spentUsd: number;
  spendableUsd: number;
  cacheBalanceUsd: number;
};

/** RLS app db or admin/bypass client (autorun / webhooks). */
export type SpendableDb = Db | ReturnType<typeof getAdminDb>;

function creditsFromWorkspace(workspace: Workspace): Credits {
  return {
    balanceUsd: roundUsd(Number(workspace.creditsBalanceUsd)),
    startingBalanceUsd: roundUsd(Number(workspace.startingBalanceUsd)),
  };
}

export type SpendableLedgerRow = {
  entryType: string;
  amountUsd: string | number;
  stripeVerifiedAt: Date | string | null;
  grantSignature?: string | null;
  workspaceId?: string;
  clerkOrgId?: string;
  createdAt?: Date | string | null;
};

export type SpendableRunRow = {
  costUsd: string | number | null;
  feeUsd: string | number | null;
  createdAt?: Date | string | null;
};

/** Pure spendable math (ledger + runs vs cache). */
export function computeSpendableBudget(input: {
  cacheBalanceUsd: number;
  ledgerRows: SpendableLedgerRow[];
  runRows: SpendableRunRow[];
  workspaceId: string;
  clerkOrgId: string;
  trialSecret?: string | null;
}): SpendableBudget {
  let verifiedPurchasesUsd = 0;
  let trialUsd = 0;
  let debitUsd = 0;
  let firstGrantAtMs: number | null = null;
  const seenTrialSignatures = new Set<string>();
  for (const row of input.ledgerRows) {
    const amount = roundUsd(Number(row.amountUsd));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (row.entryType === "purchase" && row.stripeVerifiedAt) {
      verifiedPurchasesUsd = roundUsd(verifiedPurchasesUsd + amount);
      firstGrantAtMs = earlierMs(firstGrantAtMs, row.createdAt);
    } else if (row.entryType === "trial") {
      const workspaceId = row.workspaceId ?? input.workspaceId;
      const clerkOrgId = row.clerkOrgId ?? input.clerkOrgId;
      if (
        !verifyTrialGrantSignature({
          workspaceId,
          clerkOrgId,
          amountUsd: amount,
          signature: row.grantSignature,
          secret: input.trialSecret,
        })
      ) {
        continue;
      }
      const signatureKey = row.grantSignature ?? `${workspaceId}|${amount}`;
      if (seenTrialSignatures.has(signatureKey)) continue;
      seenTrialSignatures.add(signatureKey);
      trialUsd = roundUsd(trialUsd + amount);
      firstGrantAtMs = earlierMs(firstGrantAtMs, row.createdAt);
    } else if (row.entryType === "debit") {
      debitUsd = roundUsd(debitUsd + amount);
    }
  }

  let runChargeUsd = 0;
  for (const row of input.runRows) {
    if (row.costUsd == null) continue;
    if (isBeforeGrant(row.createdAt, firstGrantAtMs)) continue;
    const cost = Number(row.costUsd);
    if (!Number.isFinite(cost) || cost < 0) continue;
    if (row.feeUsd != null) {
      const fee = Number(row.feeUsd);
      if (Number.isFinite(fee)) {
        runChargeUsd = roundUsd(runChargeUsd + cost + fee);
        continue;
      }
    }
    runChargeUsd = roundUsd(runChargeUsd + chargeUsd(cost));
  }

  const spentUsd = roundUsd(Math.max(debitUsd, runChargeUsd));
  const spendableUsd = Math.max(
    0,
    roundUsd(verifiedPurchasesUsd + trialUsd - spentUsd),
  );
  const cacheBalanceUsd = roundUsd(input.cacheBalanceUsd);

  return {
    verifiedPurchasesUsd,
    trialUsd,
    debitUsd,
    runChargeUsd,
    spentUsd,
    spendableUsd,
    cacheBalanceUsd,
  };
}

export async function getSpendableBudget(
  workspace: Workspace,
  db: SpendableDb = getDb(),
): Promise<SpendableBudget> {
  const [ledgerRows, runRows] = await Promise.all([
    db
      .select({
        entryType: creditLedger.entryType,
        amountUsd: creditLedger.amountUsd,
        stripeVerifiedAt: creditLedger.stripeVerifiedAt,
        grantSignature: creditLedger.grantSignature,
        workspaceId: creditLedger.workspaceId,
        clerkOrgId: creditLedger.clerkOrgId,
        createdAt: creditLedger.createdAt,
      })
      .from(creditLedger)
      .where(eq(creditLedger.workspaceId, workspace.id)),
    db
      .select({
        costUsd: runs.costUsd,
        feeUsd: runs.feeUsd,
        createdAt: runs.createdAt,
      })
      .from(runs)
      .where(eq(runs.workspaceId, workspace.id)),
  ]);

  return computeSpendableBudget({
    cacheBalanceUsd: Number(workspace.creditsBalanceUsd),
    ledgerRows,
    runRows,
    workspaceId: workspace.id,
    clerkOrgId: workspace.clerkOrgId,
  });
}

/** Align the cached workspace balance with ledger-backed spendable. */
export async function clampCreditsToSpendable(
  workspace: Workspace,
  db: SpendableDb = getDb(),
): Promise<{ credits: Credits; budget: SpendableBudget }> {
  const budget = await getSpendableBudget(workspace, db);
  if (budget.cacheBalanceUsd === budget.spendableUsd) {
    return { credits: creditsFromWorkspace(workspace), budget };
  }

  const updated = await db
    .update(workspaces)
    .set({ creditsBalanceUsd: budget.spendableUsd.toFixed(6) })
    .where(eq(workspaces.id, workspace.id))
    .returning();

  return {
    credits: creditsFromWorkspace(updated[0] ?? workspace),
    budget: { ...budget, cacheBalanceUsd: budget.spendableUsd },
  };
}

/** Throws when ledger-backed spendable cannot cover `neededUsd`. */
export async function assertSpendableAtLeast(
  workspace: Workspace,
  neededUsd: number,
  db: SpendableDb = getDb(),
): Promise<{ credits: Credits; budget: SpendableBudget }> {
  const needed = roundUsd(neededUsd);
  const clamped = await clampCreditsToSpendable(workspace, db);
  if (clamped.budget.spendableUsd >= needed) return clamped;
  throw new Error(
    `Insufficient credits (balance=${clamped.budget.spendableUsd}, needed≈${needed}).`,
  );
}

export function isInsufficientCreditsError(error: unknown): boolean {
  return (
    error instanceof Error && error.message.startsWith("Insufficient credits")
  );
}

function earlierMs(
  current: number | null,
  value: Date | string | null | undefined,
): number | null {
  const next = toMs(value);
  if (next == null) return current;
  if (current == null) return next;
  return Math.min(current, next);
}

function isBeforeGrant(
  createdAt: Date | string | null | undefined,
  firstGrantAtMs: number | null,
): boolean {
  if (firstGrantAtMs == null) return false;
  const runAt = toMs(createdAt);
  if (runAt == null) return false;
  return runAt < firstGrantAtMs;
}

function toMs(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}
