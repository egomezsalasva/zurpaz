import { clerkClient } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import type { Credits } from "@/lib/credits/credit-fields";
import {
  requireTrialCreditSecret,
  signTrialGrant,
} from "@/lib/credits/trial-credit-signature";
import { getDb } from "@/lib/db";
import { creditLedger, type Workspace, workspaces } from "@/lib/db/schema";

const TRIAL_METADATA_KEY = "trialCreditUsd";

function creditsFromWorkspace(workspace: Workspace): Credits {
  return {
    balanceUsd: roundUsd(Number(workspace.creditsBalanceUsd)),
    startingBalanceUsd: roundUsd(Number(workspace.startingBalanceUsd)),
  };
}

function parseTrialCreditUsd(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return roundUsd(value);
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return roundUsd(parsed);
  }
  return null;
}

export async function applyTrialCredit(
  workspace: Workspace,
  amountUsd: number,
  options?: { note?: string; createdBy?: string },
): Promise<Credits> {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error("Trial amount must be a positive number.");
  }
  const amount = roundUsd(amountUsd);
  const balance = roundUsd(Number(workspace.creditsBalanceUsd));
  const starting = roundUsd(Number(workspace.startingBalanceUsd));
  const nextBalance = roundUsd(balance + amount);
  const nextStarting = starting > 0 ? starting : amount;
  const grantSignature = signTrialGrant({
    workspaceId: workspace.id,
    clerkOrgId: workspace.clerkOrgId,
    amountUsd: amount,
    secret: requireTrialCreditSecret(),
  });

  const db = getDb();
  // Same grant signature can race from parallel Clerk reads; keep one ledger row.
  const existing = await db
    .select({ id: creditLedger.id })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.workspaceId, workspace.id),
        eq(creditLedger.entryType, "trial"),
        eq(creditLedger.grantSignature, grantSignature),
      ),
    )
    .limit(1);
  if (existing[0]) {
    return creditsFromWorkspace(workspace);
  }

  await db.insert(creditLedger).values({
    workspaceId: workspace.id,
    clerkOrgId: workspace.clerkOrgId,
    entryType: "trial",
    amountUsd: amount.toFixed(6),
    grantSignature,
    note: options?.note ?? null,
    createdBy: options?.createdBy ?? null,
  });

  const updated = await db
    .update(workspaces)
    .set({
      creditsBalanceUsd: nextBalance.toFixed(6),
      startingBalanceUsd: nextStarting.toFixed(6),
    })
    .where(eq(workspaces.id, workspace.id))
    .returning();

  return creditsFromWorkspace(updated[0]!);
}

async function consumePendingTrialCreditLocked(
  workspace: Workspace,
): Promise<Workspace> {
  const db = getDb();
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtext(${workspace.clerkOrgId}))`,
  );

  const client = await clerkClient();
  const org = await client.organizations.getOrganization({
    organizationId: workspace.clerkOrgId,
  });
  const amount = parseTrialCreditUsd(org.privateMetadata?.[TRIAL_METADATA_KEY]);
  if (amount == null) return workspace;

  await client.organizations.updateOrganizationMetadata(workspace.clerkOrgId, {
    privateMetadata: {
      [TRIAL_METADATA_KEY]: null,
    },
  });

  await applyTrialCredit(workspace, amount, {
    createdBy: "system",
  });

  const rows = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspace.id))
    .limit(1);
  return rows[0] ?? workspace;
}

export async function consumePendingTrialCredit(
  workspace: Workspace,
): Promise<Workspace> {
  try {
    return await consumePendingTrialCreditLocked(workspace);
  } catch (error) {
    console.error("pending trial credit consume failed", error);
    return workspace;
  }
}
