import { desc, eq } from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import { getDb } from "@/lib/db";
import { type CreditLedgerEntryType, creditLedger } from "@/lib/db/schema";
import { type Engine, isEngine } from "@/lib/runs/run-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

export type CreditLedgerEntry = {
  id: string;
  entryType: CreditLedgerEntryType;
  amountUsd: number;
  runId: string | null;
  sampleId: string | null;
  engine: Engine | null;
  note: string | null;
  stripeVerified: boolean;
  createdAt: string;
};

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export async function listCreditLedgerEntries(options?: {
  limit?: number;
}): Promise<CreditLedgerEntry[]> {
  const limit = clampLimit(options?.limit);
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select({
        id: creditLedger.id,
        entryType: creditLedger.entryType,
        amountUsd: creditLedger.amountUsd,
        runId: creditLedger.runId,
        sampleId: creditLedger.sampleId,
        engine: creditLedger.engine,
        note: creditLedger.note,
        stripeVerifiedAt: creditLedger.stripeVerifiedAt,
        createdAt: creditLedger.createdAt,
      })
      .from(creditLedger)
      .where(eq(creditLedger.workspaceId, workspace.id))
      .orderBy(desc(creditLedger.createdAt))
      .limit(limit);

    return rows.map((row) => ({
      id: row.id,
      entryType: row.entryType,
      amountUsd: roundUsd(Number(row.amountUsd)),
      runId: row.runId,
      sampleId: row.sampleId,
      engine:
        typeof row.engine === "string" && isEngine(row.engine)
          ? row.engine
          : null,
      note: row.note,
      stripeVerified: row.stripeVerifiedAt != null,
      createdAt: row.createdAt.toISOString(),
    }));
  });
}

function clampLimit(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_LIMIT;
  }
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(value)));
}
