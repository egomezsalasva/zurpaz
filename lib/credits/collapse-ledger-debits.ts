import { and, eq, inArray } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import { getAdminDb } from "@/lib/db/admin";
import { creditLedger, runs } from "@/lib/db/schema";
import { type Engine, isEngine } from "@/lib/runs/run-fields";

export type CollapseLedgerResult = {
  workspaceId: string;
  groupsCollapsed: number;
  rowsRemoved: number;
  rowsWritten: number;
  rowsLabeled: number;
};

/**
 * Collapse fine-grained debit rows into one per (sampleId, engine).
 * Uses ledger.sampleId/engine when set; otherwise joins runs via runId.
 */
export async function collapseLedgerDebitsForWorkspace(
  workspaceId: string,
): Promise<CollapseLedgerResult> {
  const db = getAdminDb();

  const rows = await db
    .select({
      id: creditLedger.id,
      amountUsd: creditLedger.amountUsd,
      runId: creditLedger.runId,
      sampleId: creditLedger.sampleId,
      engine: creditLedger.engine,
      note: creditLedger.note,
      clerkOrgId: creditLedger.clerkOrgId,
      createdAt: creditLedger.createdAt,
      createdBy: creditLedger.createdBy,
      runSampleId: runs.sampleId,
      runEngine: runs.engine,
    })
    .from(creditLedger)
    .leftJoin(runs, eq(creditLedger.runId, runs.id))
    .where(
      and(
        eq(creditLedger.workspaceId, workspaceId),
        eq(creditLedger.entryType, "debit"),
      ),
    );

  type Bucket = {
    ids: string[];
    amountUsd: number;
    runId: string | null;
    sampleId: string;
    engine: Engine;
    note: string | null;
    clerkOrgId: string;
    createdAt: Date;
    createdBy: string | null;
    needsRewrite: boolean;
  };

  const buckets = new Map<string, Bucket>();

  for (const row of rows) {
    const sampleId =
      (typeof row.sampleId === "string" && row.sampleId.trim()) ||
      (typeof row.runSampleId === "string" && row.runSampleId.trim()) ||
      "";
    const engineRaw =
      (typeof row.engine === "string" && row.engine.trim()) ||
      (typeof row.runEngine === "string" && row.runEngine.trim()) ||
      "";
    if (!sampleId || !isEngine(engineRaw)) {
      continue;
    }

    const key = `${sampleId}|${engineRaw}`;
    const amount = roundUsd(Number(row.amountUsd));
    const existing = buckets.get(key);
    const missingOnLedger = !row.sampleId || !row.engine;
    if (existing) {
      existing.ids.push(row.id);
      existing.amountUsd = roundUsd(existing.amountUsd + amount);
      existing.runId = row.runId ?? existing.runId;
      if (row.createdAt > existing.createdAt) {
        existing.createdAt = row.createdAt;
      }
      existing.needsRewrite = true;
      if (row.note && !existing.note) existing.note = row.note;
    } else {
      buckets.set(key, {
        ids: [row.id],
        amountUsd: amount,
        runId: row.runId,
        sampleId,
        engine: engineRaw,
        note: row.note,
        clerkOrgId: row.clerkOrgId,
        createdAt: row.createdAt,
        createdBy: row.createdBy,
        needsRewrite: missingOnLedger,
      });
    }
  }

  let groupsCollapsed = 0;
  let rowsRemoved = 0;
  let rowsWritten = 0;
  let rowsLabeled = 0;

  for (const bucket of buckets.values()) {
    if (!bucket.needsRewrite && bucket.ids.length === 1) continue;

    if (bucket.ids.length === 1 && bucket.needsRewrite) {
      await db
        .update(creditLedger)
        .set({
          sampleId: bucket.sampleId,
          engine: bucket.engine,
        })
        .where(eq(creditLedger.id, bucket.ids[0]!));
      rowsLabeled += 1;
      continue;
    }

    groupsCollapsed += 1;
    rowsRemoved += bucket.ids.length;
    await db.delete(creditLedger).where(inArray(creditLedger.id, bucket.ids));
    await db.insert(creditLedger).values({
      workspaceId,
      clerkOrgId: bucket.clerkOrgId,
      entryType: "debit",
      amountUsd: bucket.amountUsd.toFixed(6),
      runId: bucket.runId,
      sampleId: bucket.sampleId,
      engine: bucket.engine,
      note: bucket.note,
      createdBy: bucket.createdBy,
      createdAt: bucket.createdAt,
    });
    rowsWritten += 1;
  }

  return {
    workspaceId,
    groupsCollapsed,
    rowsRemoved,
    rowsWritten,
    rowsLabeled,
  };
}

export async function collapseLedgerDebitsForAllWorkspaces(): Promise<
  CollapseLedgerResult[]
> {
  const db = getAdminDb();
  const workspaceRows = await db
    .selectDistinct({ workspaceId: creditLedger.workspaceId })
    .from(creditLedger)
    .where(eq(creditLedger.entryType, "debit"));

  const results: CollapseLedgerResult[] = [];
  for (const row of workspaceRows) {
    results.push(await collapseLedgerDebitsForWorkspace(row.workspaceId));
  }
  return results;
}
