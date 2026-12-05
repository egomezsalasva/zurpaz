import { and, eq, sql } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import type { Credits } from "@/lib/credits/credit-fields";
import { clampCreditsToSpendable } from "@/lib/credits/credit-spendable";
import { getDb } from "@/lib/db";
import { creditLedger, type Workspace, workspaces } from "@/lib/db/schema";
import type { Engine } from "@/lib/runs/run-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

export type { Credits } from "@/lib/credits/credit-fields";

export type DebitCreditsOptions = {
  runId?: string;
  sampleId?: string;
  engine?: Engine;
};

function creditsFromWorkspace(workspace: Workspace): Credits {
  return {
    balanceUsd: roundUsd(Number(workspace.creditsBalanceUsd)),
    startingBalanceUsd: roundUsd(Number(workspace.startingBalanceUsd)),
  };
}

export async function readCredits(): Promise<Credits> {
  return withWorkspace(async ({ workspace }) => {
    const { credits } = await clampCreditsToSpendable(workspace);
    return credits;
  });
}

export async function debitCredits(
  amountUsd: number,
  options?: DebitCreditsOptions,
): Promise<Credits> {
  if (!Number.isFinite(amountUsd) || amountUsd < 0) {
    throw new Error("Debit amount must be a non-negative number.");
  }
  const amount = roundUsd(amountUsd);

  return withWorkspace(async ({ workspace }) => {
    const { credits, budget } = await clampCreditsToSpendable(workspace);
    if (amount === 0) return credits;

    if (budget.spendableUsd < amount) {
      throw new Error(
        `Insufficient credits (balance=${budget.spendableUsd}, debit=${amount}).`,
      );
    }

    const amountSql = amount.toFixed(6);
    const db = getDb();
    const updated = await db
      .update(workspaces)
      .set({
        creditsBalanceUsd: sql`${workspaces.creditsBalanceUsd} - ${amountSql}::numeric`,
      })
      .where(
        and(
          eq(workspaces.id, workspace.id),
          sql`${workspaces.creditsBalanceUsd} >= ${amountSql}::numeric`,
        ),
      )
      .returning();

    if (!updated[0]) {
      throw new Error(
        `Insufficient credits (balance=${budget.spendableUsd}, debit=${amount}).`,
      );
    }

    await recordDebit(db, {
      workspaceId: workspace.id,
      clerkOrgId: workspace.clerkOrgId,
      amountSql,
      amount,
      runId: options?.runId ?? null,
      sampleId: options?.sampleId ?? null,
      engine: options?.engine ?? null,
    });

    return creditsFromWorkspace(updated[0]);
  });
}

async function recordDebit(
  db: ReturnType<typeof getDb>,
  input: {
    workspaceId: string;
    clerkOrgId: string;
    amountSql: string;
    amount: number;
    runId: string | null;
    sampleId: string | null;
    engine: Engine | null;
  },
): Promise<void> {
  if (input.sampleId && input.engine) {
    const existing = await db
      .select({
        id: creditLedger.id,
        amountUsd: creditLedger.amountUsd,
      })
      .from(creditLedger)
      .where(
        and(
          eq(creditLedger.workspaceId, input.workspaceId),
          eq(creditLedger.entryType, "debit"),
          eq(creditLedger.sampleId, input.sampleId),
          eq(creditLedger.engine, input.engine),
        ),
      )
      .limit(1);

    const row = existing[0];
    if (row) {
      const nextAmount = roundUsd(Number(row.amountUsd) + input.amount);
      await db
        .update(creditLedger)
        .set({
          amountUsd: nextAmount.toFixed(6),
          runId: input.runId,
        })
        .where(eq(creditLedger.id, row.id));
      return;
    }
  }

  await db.insert(creditLedger).values({
    workspaceId: input.workspaceId,
    clerkOrgId: input.clerkOrgId,
    entryType: "debit",
    amountUsd: input.amountSql,
    runId: input.runId,
    sampleId: input.sampleId,
    engine: input.engine,
  });
}
