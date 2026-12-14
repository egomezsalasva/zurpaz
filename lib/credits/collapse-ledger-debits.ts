import { and, eq, inArray } from "drizzle-orm";
import { chargeUsd, roundUsd } from "@/lib/cost";
import { getDb } from "@/lib/db";
import { getAdminDb } from "@/lib/db/admin";
import { creditLedger, runs } from "@/lib/db/schema";
import { type Engine, isEngine } from "@/lib/runs/run-fields";

type LedgerDb = ReturnType<typeof getDb> | ReturnType<typeof getAdminDb>;

export type CollapseLedgerResult = {
  workspaceId: string;
  groupsCollapsed: number;
  rowsRemoved: number;
  rowsWritten: number;
  rowsLabeled: number;
  orphansMatched: number;
};

const MATCH_WINDOW_MS = 10 * 60 * 1000;
const AMOUNT_EPS = 0.000_05;

type OrphanDebit = {
  id: string;
  amountUsd: number;
  runId: string | null;
  note: string | null;
  clerkOrgId: string;
  createdAt: Date;
  createdBy: string | null;
};

type ResolvedDebit = {
  id: string;
  amountUsd: number;
  runId: string | null;
  sampleId: string;
  engine: Engine;
  note: string | null;
  clerkOrgId: string;
  createdAt: Date;
  createdBy: string | null;
  missingOnLedger: boolean;
};

type RunCandidate = {
  id: string;
  sampleId: string;
  engine: Engine;
  charge: number;
  createdAt: Date;
  used: boolean;
};

/**
 * Collapse fine-grained debit rows into one per (sampleId, engine).
 * Resolves missing sample/engine via runId, amount+time match, then sample window.
 */
export async function collapseLedgerDebitsForWorkspace(
  workspaceId: string,
  db: LedgerDb = getDb(),
): Promise<CollapseLedgerResult> {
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

  const resolved: ResolvedDebit[] = [];
  const orphans: OrphanDebit[] = [];

  for (const row of rows) {
    const sampleId =
      (typeof row.sampleId === "string" && row.sampleId.trim()) ||
      (typeof row.runSampleId === "string" && row.runSampleId.trim()) ||
      "";
    const engineRaw =
      (typeof row.engine === "string" && row.engine.trim()) ||
      (typeof row.runEngine === "string" && row.runEngine.trim()) ||
      "";
    const amount = roundUsd(Number(row.amountUsd));
    if (sampleId && isEngine(engineRaw)) {
      resolved.push({
        id: row.id,
        amountUsd: amount,
        runId: row.runId,
        sampleId,
        engine: engineRaw,
        note: row.note,
        clerkOrgId: row.clerkOrgId,
        createdAt: row.createdAt,
        createdBy: row.createdBy,
        missingOnLedger: !row.sampleId || !row.engine,
      });
      continue;
    }
    orphans.push({
      id: row.id,
      amountUsd: amount,
      runId: row.runId,
      note: row.note,
      clerkOrgId: row.clerkOrgId,
      createdAt: row.createdAt,
      createdBy: row.createdBy,
    });
  }

  let orphansMatched = 0;
  let groupsCollapsed = 0;
  let rowsRemoved = 0;
  let rowsWritten = 0;
  let rowsLabeled = 0;

  if (orphans.length > 0) {
    const candidates = await loadRunCandidates(db, workspaceId);
    const stillOrphan: OrphanDebit[] = [];

    for (const orphan of orphans) {
      const best = matchOrphanToRun(orphan, candidates);
      if (!best) {
        stillOrphan.push(orphan);
        continue;
      }
      best.used = true;
      orphansMatched += 1;
      resolved.push({
        id: orphan.id,
        amountUsd: orphan.amountUsd,
        runId: orphan.runId ?? best.id,
        sampleId: best.sampleId,
        engine: best.engine,
        note: orphan.note,
        clerkOrgId: orphan.clerkOrgId,
        createdAt: orphan.createdAt,
        createdBy: orphan.createdBy,
        missingOnLedger: true,
      });
    }

    if (stillOrphan.length > 0) {
      const rebuilt = await rebuildOrphansFromSampleWindows({
        db,
        workspaceId,
        orphans: stillOrphan,
        candidates,
      });
      orphansMatched += rebuilt.orphansMatched;
      groupsCollapsed += rebuilt.groupsCollapsed;
      rowsRemoved += rebuilt.rowsRemoved;
      rowsWritten += rebuilt.rowsWritten;
    }
  }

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
  for (const row of resolved) {
    const key = `${row.sampleId}|${row.engine}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.ids.push(row.id);
      existing.amountUsd = roundUsd(existing.amountUsd + row.amountUsd);
      existing.runId = row.runId ?? existing.runId;
      if (row.createdAt > existing.createdAt) {
        existing.createdAt = row.createdAt;
      }
      existing.needsRewrite = true;
      if (row.note && !existing.note) existing.note = row.note;
    } else {
      buckets.set(key, {
        ids: [row.id],
        amountUsd: row.amountUsd,
        runId: row.runId,
        sampleId: row.sampleId,
        engine: row.engine,
        note: row.note,
        clerkOrgId: row.clerkOrgId,
        createdAt: row.createdAt,
        createdBy: row.createdBy,
        needsRewrite: row.missingOnLedger,
      });
    }
  }

  for (const bucket of buckets.values()) {
    if (!bucket.needsRewrite && bucket.ids.length === 1) continue;

    if (bucket.ids.length === 1 && bucket.needsRewrite) {
      await db
        .update(creditLedger)
        .set({
          sampleId: bucket.sampleId,
          engine: bucket.engine,
          runId: bucket.runId,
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
    orphansMatched,
  };
}

async function loadRunCandidates(
  db: LedgerDb,
  workspaceId: string,
): Promise<RunCandidate[]> {
  const runRows = await db
    .select({
      id: runs.id,
      sampleId: runs.sampleId,
      engine: runs.engine,
      costUsd: runs.costUsd,
      feeUsd: runs.feeUsd,
      createdAt: runs.createdAt,
    })
    .from(runs)
    .where(eq(runs.workspaceId, workspaceId));

  const candidates: RunCandidate[] = [];
  for (const run of runRows) {
    if (
      typeof run.sampleId !== "string" ||
      !run.sampleId.trim() ||
      typeof run.engine !== "string" ||
      !isEngine(run.engine)
    ) {
      continue;
    }
    const cost = Number(run.costUsd);
    if (!Number.isFinite(cost) || cost < 0) continue;
    const fee =
      run.feeUsd != null && Number.isFinite(Number(run.feeUsd))
        ? Number(run.feeUsd)
        : null;
    const charge =
      fee != null ? roundUsd(cost + fee) : roundUsd(chargeUsd(cost));
    candidates.push({
      id: run.id,
      sampleId: run.sampleId.trim(),
      engine: run.engine,
      charge,
      createdAt: run.createdAt,
      used: false,
    });
  }
  return candidates;
}

function matchOrphanToRun(
  orphan: OrphanDebit,
  candidates: RunCandidate[],
): RunCandidate | null {
  let best: RunCandidate | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate.used) continue;
    if (Math.abs(candidate.charge - orphan.amountUsd) > AMOUNT_EPS) continue;
    const delta = Math.abs(
      candidate.createdAt.getTime() - orphan.createdAt.getTime(),
    );
    if (delta > MATCH_WINDOW_MS) continue;
    if (delta < bestDelta) {
      best = candidate;
      bestDelta = delta;
    }
  }
  return best;
}

async function rebuildOrphansFromSampleWindows(input: {
  db: LedgerDb;
  workspaceId: string;
  orphans: OrphanDebit[];
  candidates: RunCandidate[];
}): Promise<{
  orphansMatched: number;
  groupsCollapsed: number;
  rowsRemoved: number;
  rowsWritten: number;
}> {
  const { db, workspaceId, orphans, candidates } = input;
  if (orphans.length === 0 || candidates.length === 0) {
    return {
      orphansMatched: 0,
      groupsCollapsed: 0,
      rowsRemoved: 0,
      rowsWritten: 0,
    };
  }

  type SampleWindow = {
    sampleId: string;
    minAt: number;
    maxAt: number;
    byEngine: Map<
      Engine,
      { amountUsd: number; runId: string; createdAt: Date }
    >;
  };

  const samples = new Map<string, SampleWindow>();
  for (const candidate of candidates) {
    const at = candidate.createdAt.getTime();
    const existing = samples.get(candidate.sampleId);
    if (!existing) {
      samples.set(candidate.sampleId, {
        sampleId: candidate.sampleId,
        minAt: at,
        maxAt: at,
        byEngine: new Map([
          [
            candidate.engine,
            {
              amountUsd: candidate.charge,
              runId: candidate.id,
              createdAt: candidate.createdAt,
            },
          ],
        ]),
      });
      continue;
    }
    existing.minAt = Math.min(existing.minAt, at);
    existing.maxAt = Math.max(existing.maxAt, at);
    const engineRow = existing.byEngine.get(candidate.engine);
    if (engineRow) {
      engineRow.amountUsd = roundUsd(engineRow.amountUsd + candidate.charge);
      if (candidate.createdAt > engineRow.createdAt) {
        engineRow.createdAt = candidate.createdAt;
        engineRow.runId = candidate.id;
      }
    } else {
      existing.byEngine.set(candidate.engine, {
        amountUsd: candidate.charge,
        runId: candidate.id,
        createdAt: candidate.createdAt,
      });
    }
  }

  let orphansMatched = 0;
  let groupsCollapsed = 0;
  let rowsRemoved = 0;
  let rowsWritten = 0;
  const claimed = new Set<string>();

  for (const sample of samples.values()) {
    const inWindow = orphans.filter((orphan) => {
      if (claimed.has(orphan.id)) return false;
      const at = orphan.createdAt.getTime();
      return (
        at >= sample.minAt - MATCH_WINDOW_MS &&
        at <= sample.maxAt + MATCH_WINDOW_MS
      );
    });
    if (inWindow.length === 0) continue;

    const orphanTotal = roundUsd(
      inWindow.reduce((sum, row) => sum + row.amountUsd, 0),
    );
    const sampleTotal = roundUsd(
      [...sample.byEngine.values()].reduce(
        (sum, row) => sum + row.amountUsd,
        0,
      ),
    );
    if (
      Math.abs(orphanTotal - sampleTotal) > Math.max(0.01, sampleTotal * 0.15)
    ) {
      continue;
    }

    const template = inWindow[0]!;
    for (const orphan of inWindow) claimed.add(orphan.id);
    orphansMatched += inWindow.length;
    groupsCollapsed += 1;
    rowsRemoved += inWindow.length;

    await db.delete(creditLedger).where(
      inArray(
        creditLedger.id,
        inWindow.map((row) => row.id),
      ),
    );

    for (const [engine, engineRow] of sample.byEngine) {
      await db.insert(creditLedger).values({
        workspaceId,
        clerkOrgId: template.clerkOrgId,
        entryType: "debit",
        amountUsd: engineRow.amountUsd.toFixed(6),
        runId: engineRow.runId,
        sampleId: sample.sampleId,
        engine,
        note: template.note,
        createdBy: template.createdBy,
        createdAt: engineRow.createdAt,
      });
      rowsWritten += 1;
    }
  }

  return { orphansMatched, groupsCollapsed, rowsRemoved, rowsWritten };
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
    results.push(
      await collapseLedgerDebitsForWorkspace(row.workspaceId, getAdminDb()),
    );
  }
  return results;
}
