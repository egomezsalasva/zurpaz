import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import {
  canAffordSample,
  estimateSampleChargeUsd,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import { normalizeBrand } from "@/lib/brand/brand";
import type { BrandSettings } from "@/lib/brand/brand-fields";
import { roundUsd } from "@/lib/cost";
import { clampCreditsToSpendable } from "@/lib/credits/credit-spendable";
import { getAdminDb } from "@/lib/db/admin";
import {
  creditLedger,
  prompts,
  runs,
  type Workspace,
  workspaces,
} from "@/lib/db/schema";
import { isDemoOrg } from "@/lib/demo/demo";
import { rethrowNeonQuota } from "@/lib/neon-quota";
import { isLanguage, type Prompt } from "@/lib/prompts/prompt-fields";
import {
  isQuotaOrBillingMessage,
  isRetryableRateLimitError,
  type RateLimitError,
} from "@/lib/rate-limit";
import { executeEngineRun } from "@/lib/runs/execute-run";
import {
  ENGINES,
  type Engine,
  isEngine,
  type Run,
} from "@/lib/runs/run-fields";
import {
  cadenceIntervalMs,
  isScheduleCadence,
  isWorkspaceAutorunDue,
} from "@/lib/visibility/visibility-autorun";
import { scheduleAfterAutorun } from "@/lib/visibility/visibility-schedule";

/** Cap how many orgs one dispatcher tick fans out (each gets its own invocation). */
const MAX_DISPATCH_PER_TICK = 50;

export type DueWorkspaceRef = {
  id: string;
  clerkOrgId: string;
};

export type AutorunWorkspaceResult = {
  workspaceId: string;
  status: "ran" | "skipped" | "not_due";
  reason?: string;
};

export type AutorunPrepareOk = {
  ok: true;
  workspaceId: string;
  sampleId: string;
  cadence: ScheduleCadence;
  brand: BrandSettings;
  prompts: Prompt[];
  nowIso: string;
  /** Slot that made this run due; used to advance without clock drift. */
  scheduledNextAtIso: string | null;
};

export type AutorunPrepareResult =
  | AutorunPrepareOk
  | { ok: false; status: "skipped" | "not_due"; reason: string };

/** Due workspaces for the autorun dispatcher (IDs only). */
export async function listDueAutorunWorkspaces(
  now: Date = new Date(),
): Promise<DueWorkspaceRef[]> {
  try {
    const db = getAdminDb();
    const dailyCutoff = new Date(now.getTime() - cadenceIntervalMs("daily"));
    const weeklyCutoff = new Date(now.getTime() - cadenceIntervalMs("weekly"));
    const biweeklyCutoff = new Date(
      now.getTime() - cadenceIntervalMs("biweekly"),
    );

    // Filter + limit in SQL so hourly ticks do not pull the full workspace table.
    const rows = await db
      .select({
        id: workspaces.id,
        clerkOrgId: workspaces.clerkOrgId,
        visibilitySchedule: workspaces.visibilitySchedule,
        visibilityAutorunNextAt: workspaces.visibilityAutorunNextAt,
        visibilityAutorunLastAt: workspaces.visibilityAutorunLastAt,
      })
      .from(workspaces)
      .where(
        or(
          isNull(workspaces.visibilityAutorunNextAt),
          lte(workspaces.visibilityAutorunNextAt, now),
          isNull(workspaces.visibilityAutorunLastAt),
          and(
            eq(workspaces.visibilitySchedule, "weekly"),
            lte(workspaces.visibilityAutorunLastAt, weeklyCutoff),
          ),
          and(
            eq(workspaces.visibilitySchedule, "biweekly"),
            lte(workspaces.visibilityAutorunLastAt, biweeklyCutoff),
          ),
          and(
            eq(workspaces.visibilitySchedule, "daily"),
            lte(workspaces.visibilityAutorunLastAt, dailyCutoff),
          ),
        ),
      )
      .orderBy(sql`${workspaces.visibilityAutorunNextAt} ASC NULLS FIRST`)
      .limit(MAX_DISPATCH_PER_TICK);

    return rows
      .filter((row) => isWorkspaceAutorunDue(row, now))
      .filter((row) => !isDemoOrg(row.clerkOrgId))
      .map((row) => ({ id: row.id, clerkOrgId: row.clerkOrgId }));
  } catch (error) {
    rethrowNeonQuota(error);
  }
}

/** Load due/credits/prompts for a durable autorun (Inngest prepare step). */
export async function prepareVisibilityAutorun(
  workspaceId: string,
  now: Date = new Date(),
): Promise<AutorunPrepareResult> {
  const db = getAdminDb();
  const rows = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const workspace = rows[0];
  if (!workspace) {
    return {
      ok: false,
      status: "skipped",
      reason: "Workspace not found.",
    };
  }

  if (isDemoOrg(workspace.clerkOrgId)) {
    return {
      ok: false,
      status: "skipped",
      reason: "Demo workspace.",
    };
  }

  if (!isWorkspaceAutorunDue(workspace, now)) {
    return {
      ok: false,
      status: "not_due",
      reason: `nextAt=${workspace.visibilityAutorunNextAt?.toISOString() ?? "null"} lastAt=${workspace.visibilityAutorunLastAt?.toISOString() ?? "null"}`,
    };
  }

  const promptRows = await db
    .select()
    .from(prompts)
    .where(and(eq(prompts.workspaceId, workspace.id), eq(prompts.active, true)))
    .orderBy(asc(prompts.createdAt));

  const activePrompts = promptRows
    .map(toPrompt)
    .filter((prompt): prompt is Prompt => prompt !== null);

  if (activePrompts.length === 0) {
    return {
      ok: false,
      status: "skipped",
      reason: `No runnable prompts (active=${promptRows.length}, validLanguage=${activePrompts.length}).`,
    };
  }

  const { budget } = await clampCreditsToSpendable(workspace, db);
  const balance = budget.spendableUsd;
  const needed = estimateSampleChargeUsd(activePrompts.length);
  if (!canAffordSample(balance, activePrompts.length)) {
    return {
      ok: false,
      status: "skipped",
      reason: `Insufficient credits for full sample (balance=${balance}, needed≈${needed}, activePrompts=${activePrompts.length}).`,
    };
  }

  const cadence = isScheduleCadence(workspace.visibilitySchedule)
    ? workspace.visibilitySchedule
    : "daily";

  return {
    ok: true,
    workspaceId: workspace.id,
    sampleId: randomUUID(),
    cadence,
    brand: brandFromWorkspace(workspace),
    prompts: activePrompts,
    nowIso: now.toISOString(),
    scheduledNextAtIso:
      workspace.visibilityAutorunNextAt?.toISOString() ?? null,
  };
}

/** Run all engines for one prompt (one Inngest step / Vercel budget). */
export async function runVisibilityAutorunPrompt(input: {
  workspaceId: string;
  sampleId: string;
  prompt: Prompt;
  brand: BrandSettings;
}): Promise<{ completedRuns: number }> {
  const db = getAdminDb();
  const rows = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);
  const workspaceRow = rows[0];
  if (!workspaceRow) {
    return { completedRuns: 0 };
  }

  const { budget } = await clampCreditsToSpendable(workspaceRow, db);
  let creditsBalance = budget.spendableUsd;
  if (!Number.isFinite(creditsBalance) || creditsBalance <= 0) {
    return { completedRuns: 0 };
  }
  const clerkOrgId = workspaceRow.clerkOrgId;

  const pendingEngines = await enginesStillNeeded(input);
  const alreadyDone = ENGINES.length - pendingEngines.length;
  if (pendingEngines.length === 0) {
    return { completedRuns: alreadyDone };
  }

  let completedRuns = 0;
  let chargeChain: Promise<void> = Promise.resolve();
  const enqueueCharge = (amountUsd: number, run: Run): Promise<void> => {
    chargeChain = chargeChain.then(async () => {
      const amount = roundUsd(amountUsd);
      if (amount === 0) return;
      const latest = await db
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, input.workspaceId))
        .limit(1);
      const current = latest[0];
      if (!current) {
        throw new Error(
          `Insufficient credits (balance=${creditsBalance}, debit=${amount}).`,
        );
      }
      const clamped = await clampCreditsToSpendable(current, db);
      if (clamped.budget.spendableUsd < amount) {
        throw new Error(
          `Insufficient credits (balance=${clamped.budget.spendableUsd}, debit=${amount}).`,
        );
      }
      const amountSql = amount.toFixed(6);
      const updated = await db
        .update(workspaces)
        .set({
          creditsBalanceUsd: sql`${workspaces.creditsBalanceUsd} - ${amountSql}::numeric`,
        })
        .where(
          and(
            eq(workspaces.id, input.workspaceId),
            sql`${workspaces.creditsBalanceUsd} >= ${amountSql}::numeric`,
          ),
        )
        .returning({
          creditsBalanceUsd: workspaces.creditsBalanceUsd,
        });
      if (!updated[0]) {
        throw new Error(
          `Insufficient credits (balance=${clamped.budget.spendableUsd}, debit=${amount}).`,
        );
      }
      creditsBalance = roundUsd(Number(updated[0].creditsBalanceUsd));
      await recordAutorunDebit({
        workspaceId: input.workspaceId,
        clerkOrgId,
        amount,
        amountSql,
        runId: run.id,
        sampleId: run.sampleId ?? input.sampleId,
        engine: run.engine,
      });
    });
    return chargeChain;
  };

  const results = await Promise.allSettled(
    pendingEngines.map((engine) =>
      executeEngineRun({
        prompt: input.prompt,
        engine,
        sampleId: input.sampleId,
        brand: input.brand,
        persist: async (run) => {
          await insertAdminRun(input.workspaceId, run);
          completedRuns += 1;
        },
        onCharge: enqueueCharge,
      }),
    ),
  );
  await chargeChain;

  let rateLimit: RateLimitError | null = null;
  for (const result of results) {
    if (result.status !== "rejected") continue;
    // Quota/billing should already be persisted inside executeEngineRun; any
    // other rejection still fails the step.
    if (!isRetryableRateLimitError(result.reason)) throw result.reason;
    if (!rateLimit || result.reason.retryAfterMs > rateLimit.retryAfterMs) {
      rateLimit = result.reason;
    }
  }
  if (rateLimit) throw rateLimit;

  return { completedRuns: alreadyDone + completedRuns };
}

/** Engines with no row yet for this sample+prompt (safe for Inngest step retry). */
async function enginesStillNeeded(input: {
  workspaceId: string;
  sampleId: string;
  prompt: Prompt;
}): Promise<Engine[]> {
  const db = getAdminDb();
  const existing = await db
    .select({ engine: runs.engine })
    .from(runs)
    .where(
      and(
        eq(runs.workspaceId, input.workspaceId),
        eq(runs.sampleId, input.sampleId),
        eq(runs.promptId, input.prompt.id),
      ),
    );
  const done = new Set(existing.map((row) => row.engine));
  return ENGINES.filter((engine) => !done.has(engine));
}

/**
 * Engines that had any payment/quota failure in the sample must be dropped
 * entirely (including earlier ok rows) so charts never show a partial engine.
 */
export function enginesPoisonedByPayment(
  rows: { engine: string; status: string; error: string }[],
): Engine[] {
  const poisoned = new Set<Engine>();
  for (const row of rows) {
    if (row.status !== "failed") continue;
    if (!isEngine(row.engine)) continue;
    if (!isQuotaOrBillingMessage(row.error)) continue;
    poisoned.add(row.engine);
  }
  return ENGINES.filter((engine) => poisoned.has(engine));
}

/** Delete all runs for engines poisoned by payment/quota on this sample. */
export async function scrubPaymentFailedEngines(input: {
  workspaceId: string;
  sampleId: string;
}): Promise<Engine[]> {
  const db = getAdminDb();
  const rows = await db
    .select({
      engine: runs.engine,
      status: runs.status,
      error: runs.error,
    })
    .from(runs)
    .where(
      and(
        eq(runs.workspaceId, input.workspaceId),
        eq(runs.sampleId, input.sampleId),
      ),
    );

  const poisoned = enginesPoisonedByPayment(rows);
  if (poisoned.length === 0) return [];

  await db
    .delete(runs)
    .where(
      and(
        eq(runs.workspaceId, input.workspaceId),
        eq(runs.sampleId, input.sampleId),
        inArray(runs.engine, poisoned),
      ),
    );

  return poisoned;
}

/** Scrub payment-poisoned engines, then advance schedule if any runs attempted. */
export async function finalizeVisibilityAutorun(input: {
  workspaceId: string;
  sampleId: string;
  cadence: ScheduleCadence;
  nowIso: string;
  completedRuns: number;
  scheduledNextAtIso: string | null;
}): Promise<AutorunWorkspaceResult & { scrubbedEngines?: Engine[] }> {
  if (input.completedRuns === 0) {
    return {
      workspaceId: input.workspaceId,
      status: "skipped",
      reason: "No runs persisted.",
    };
  }

  const scrubbedEngines = await scrubPaymentFailedEngines({
    workspaceId: input.workspaceId,
    sampleId: input.sampleId,
  });

  const now = new Date(input.nowIso);
  const scheduledNextAt = input.scheduledNextAtIso
    ? new Date(input.scheduledNextAtIso)
    : null;
  const { lastAt, nextAt } = scheduleAfterAutorun(
    input.cadence,
    scheduledNextAt,
    now,
  );
  const db = getAdminDb();
  await db
    .update(workspaces)
    .set({
      visibilityAutorunLastAt: lastAt,
      visibilityAutorunNextAt: nextAt,
    })
    .where(eq(workspaces.id, input.workspaceId));

  return {
    workspaceId: input.workspaceId,
    status: "ran",
    scrubbedEngines,
  };
}

async function recordAutorunDebit(input: {
  workspaceId: string;
  clerkOrgId: string;
  amount: number;
  amountSql: string;
  runId: string;
  sampleId: string;
  engine: Engine;
}): Promise<void> {
  const db = getAdminDb();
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

async function insertAdminRun(workspaceId: string, run: Run): Promise<void> {
  const db = getAdminDb();
  await db.insert(runs).values({
    id: run.id,
    workspaceId,
    promptId: run.promptId,
    promptText: run.promptText,
    country: run.country,
    language: run.language,
    engine: run.engine,
    status: run.status,
    answer: run.answer,
    citations: run.citations,
    mentioned: run.mentioned,
    searched: run.searched,
    model: run.model,
    createdAt: new Date(run.createdAt),
    error: run.error,
    costUsd: run.costUsd === null ? null : run.costUsd.toFixed(6),
    costSource: run.costSource,
    feeUsd: run.feeUsd === null ? null : run.feeUsd.toFixed(6),
    sampleId: run.sampleId,
    potentialCompetitors: run.potentialCompetitors,
  });
}

function toPrompt(row: {
  id: string;
  text: string;
  country: string;
  language: string;
  active: boolean;
}): Prompt | null {
  const language = row.language.trim().toLowerCase();
  if (!isLanguage(language)) return null;
  return {
    id: row.id,
    text: row.text,
    country: row.country,
    language,
    active: row.active,
  };
}

function brandFromWorkspace(workspace: Workspace): BrandSettings {
  return normalizeBrand(workspace.brand);
}
