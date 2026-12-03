import { and, eq, sql } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import type { Credits } from "@/lib/credit-fields";
import { getDb } from "@/lib/db";
import { creditLedger, workspaces, type Workspace } from "@/lib/db/schema";
import { withWorkspace } from "@/lib/workspace";

export type { Credits } from "@/lib/credit-fields";

function creditsFromWorkspace(workspace: Workspace): Credits {
  return {
    balanceUsd: roundUsd(Number(workspace.creditsBalanceUsd)),
    startingBalanceUsd: roundUsd(Number(workspace.startingBalanceUsd)),
  };
}

export async function readCredits(): Promise<Credits> {
  return withWorkspace(async ({ workspace }) =>
    creditsFromWorkspace(workspace),
  );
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
    if (amount === 0) return creditsFromWorkspace(workspace);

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
      const balance = roundUsd(Number(workspace.creditsBalanceUsd));
      throw new Error(
        `Insufficient credits (balance=${balance}, debit=${amount}).`,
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
