import { eq } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import type { Credits } from "@/lib/credit-fields";
import { getDb } from "@/lib/db";
import { workspaces, type Workspace } from "@/lib/db/schema";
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

export async function debitCredits(amountUsd: number): Promise<Credits> {
  if (!Number.isFinite(amountUsd) || amountUsd < 0) {
    throw new Error("Debit amount must be a non-negative number.");
  }
  const amount = roundUsd(amountUsd);

  return withWorkspace(async ({ workspace }) => {
    const balance = roundUsd(Number(workspace.creditsBalanceUsd));
    const nextBalance = roundUsd(balance - amount);
    if (nextBalance < 0) {
      throw new Error(
        `Insufficient credits (balance=${balance}, debit=${amount}).`,
      );
    }

    const db = getDb();
    const updated = await db
      .update(workspaces)
      .set({ creditsBalanceUsd: nextBalance.toFixed(6) })
      .where(eq(workspaces.clerkOrgId, workspace.clerkOrgId))
      .returning();

    return creditsFromWorkspace(updated[0]!);
  });
}
