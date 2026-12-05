import { and, eq, sql } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import type { Credits } from "@/lib/credits/credit-fields";
import { clampCreditsToSpendable } from "@/lib/credits/credit-spendable";
import { getDb } from "@/lib/db";
import { creditLedger, type Workspace, workspaces } from "@/lib/db/schema";
import { withWorkspace } from "@/lib/workspace/workspace";

export type { Credits } from "@/lib/credits/credit-fields";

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
  options?: { runId?: string },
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

    await db.insert(creditLedger).values({
      workspaceId: workspace.id,
      clerkOrgId: workspace.clerkOrgId,
      entryType: "debit",
      amountUsd: amountSql,
      runId: options?.runId ?? null,
    });

    return creditsFromWorkspace(updated[0]);
  });
}
