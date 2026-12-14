import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  inArray,
  max,
  sql,
} from "drizzle-orm";
import { roundUsd } from "@/lib/cost";
import { collapseLedgerDebitsForWorkspace } from "@/lib/credits/collapse-ledger-debits";
import {
  CREDIT_LEDGER_PAGE_SIZE,
  type CreditLedgerEntry,
  type CreditLedgerPage,
} from "@/lib/credits/credit-ledger-fields";
import { getDb } from "@/lib/db";
import { getAdminDb } from "@/lib/db/admin";
import { creditLedger, runs } from "@/lib/db/schema";
import { ENGINE_MODELS } from "@/lib/models";
import { type Engine, isEngine } from "@/lib/runs/run-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

export type { CreditLedgerEntry, CreditLedgerPage };
export { CREDIT_LEDGER_PAGE_SIZE };

const DEFAULT_LIMIT = CREDIT_LEDGER_PAGE_SIZE;
const MAX_LIMIT = 100;

export async function listCreditLedgerEntries(options?: {
  limit?: number;
  offset?: number;
}): Promise<CreditLedgerPage> {
  const limit = clampLimit(options?.limit);
  const offset = clampOffset(options?.offset);
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    // Heal legacy per-prompt debit rows (admin DB so RLS cannot block rewrite).
    await collapseLedgerDebitsForWorkspace(workspace.id, getAdminDb());
    const where = eq(creditLedger.workspaceId, workspace.id);

    const [countRow, rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(creditLedger)
        .where(where)
        .then((result) => result[0]),
      db
        .select({
          id: creditLedger.id,
          entryType: creditLedger.entryType,
          amountUsd: creditLedger.amountUsd,
          runId: creditLedger.runId,
          sampleId: sql<
            string | null
          >`coalesce(${creditLedger.sampleId}, ${runs.sampleId})`,
          engine: sql<
            string | null
          >`coalesce(${creditLedger.engine}, ${runs.engine})`,
          note: creditLedger.note,
          stripeVerifiedAt: creditLedger.stripeVerifiedAt,
          createdAt: creditLedger.createdAt,
        })
        .from(creditLedger)
        .leftJoin(runs, eq(creditLedger.runId, runs.id))
        .where(where)
        .orderBy(desc(creditLedger.createdAt))
        .limit(limit)
        .offset(offset),
    ]);

    const total = Number(countRow?.total ?? 0);
    const runMeta = await runMetaForDebits(
      workspace.id,
      rows.map((row) => ({
        sampleId: row.sampleId,
        engine:
          typeof row.engine === "string" && isEngine(row.engine)
            ? row.engine
            : null,
      })),
    );

    return {
      entries: rows.map((row) => {
        const engine =
          typeof row.engine === "string" && isEngine(row.engine)
            ? row.engine
            : null;
        const sampleId =
          typeof row.sampleId === "string" && row.sampleId.trim()
            ? row.sampleId
            : null;
        const meta =
          sampleId && engine
            ? runMeta.get(debitMetaKey(sampleId, engine))
            : undefined;
        return {
          id: row.id,
          entryType: row.entryType,
          amountUsd: roundUsd(Number(row.amountUsd)),
          runId: row.runId,
          sampleId,
          engine,
          model: meta?.model ?? defaultModelForEngine(engine),
          promptCount: meta?.promptCount ?? null,
          note: row.note,
          stripeVerified: row.stripeVerifiedAt != null,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      total,
      hasMore: offset + rows.length < total,
    };
  });
}

async function runMetaForDebits(
  workspaceId: string,
  entries: Array<{ sampleId: string | null; engine: Engine | null }>,
): Promise<Map<string, { promptCount: number; model: string | null }>> {
  const sampleIds = [
    ...new Set(
      entries
        .filter((entry) => entry.sampleId && entry.engine)
        .map((entry) => entry.sampleId as string),
    ),
  ];
  const engines = [
    ...new Set(
      entries
        .filter((entry) => entry.sampleId && entry.engine)
        .map((entry) => entry.engine as Engine),
    ),
  ];
  if (sampleIds.length === 0 || engines.length === 0) {
    return new Map();
  }

  const db = getDb();
  const rows = await db
    .select({
      sampleId: runs.sampleId,
      engine: runs.engine,
      promptCount: countDistinct(runs.promptId),
      model: max(runs.model),
    })
    .from(runs)
    .where(
      and(
        eq(runs.workspaceId, workspaceId),
        inArray(runs.sampleId, sampleIds),
        inArray(runs.engine, engines),
      ),
    )
    .groupBy(runs.sampleId, runs.engine);

  const meta = new Map<string, { promptCount: number; model: string | null }>();
  for (const row of rows) {
    if (
      typeof row.sampleId !== "string" ||
      !row.sampleId ||
      typeof row.engine !== "string" ||
      !isEngine(row.engine)
    ) {
      continue;
    }
    const model =
      typeof row.model === "string" && row.model.trim()
        ? row.model.trim()
        : null;
    meta.set(debitMetaKey(row.sampleId, row.engine), {
      promptCount: Number(row.promptCount),
      model,
    });
  }
  return meta;
}

function defaultModelForEngine(engine: Engine | null): string | null {
  if (!engine) return null;
  return ENGINE_MODELS.find((entry) => entry.engine === engine)?.model ?? null;
}

function debitMetaKey(sampleId: string, engine: Engine): string {
  return `${sampleId}|${engine}`;
}

function clampLimit(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_LIMIT;
  }
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(value)));
}

function clampOffset(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}
