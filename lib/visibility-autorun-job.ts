import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { normalizeBrand } from "@/lib/brand";
import type { BrandSettings } from "@/lib/brand-fields";
import { roundUsd } from "@/lib/cost";
import { getAdminDb } from "@/lib/db/admin";
import { prompts, runs, type Workspace, workspaces } from "@/lib/db/schema";
import { executeEngineRun } from "@/lib/execute-run";
import type { ScheduleCadence } from "@/features/shared/schedule/schedule";
import { isLanguage, type Prompt } from "@/lib/prompt-fields";
import { isRateLimitError, RateLimitError } from "@/lib/rate-limit";
import { ENGINES, type Engine, type Run } from "@/lib/run-fields";
import {
  isScheduleCadence,
  isWorkspaceAutorunDue,
} from "@/lib/visibility-autorun";
import { scheduleAfterAutorun } from "@/lib/visibility-schedule";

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
};

export type AutorunPrepareResult =
  | AutorunPrepareOk
  | { ok: false; status: "skipped" | "not_due"; reason: string };

/** Due workspaces for the dispatcher (IDs only). */
export async function listDueVisibilityAutorunWorkspaces(
  now: Date = new Date(),
): Promise<DueWorkspaceRef[]> {
  const db = getAdminDb();
  const rows = await db
    .select({
      id: workspaces.id,
      clerkOrgId: workspaces.clerkOrgId,
      visibilitySchedule: workspaces.visibilitySchedule,
      visibilityAutorunNextAt: workspaces.visibilityAutorunNextAt,
      visibilityAutorunLastAt: workspaces.visibilityAutorunLastAt,
    })
    .from(workspaces)
    .orderBy(asc(workspaces.visibilityAutorunNextAt));

  return rows
    .filter((row) => isWorkspaceAutorunDue(row, now))
    .slice(0, MAX_DISPATCH_PER_TICK)
    .map((row) => ({ id: row.id, clerkOrgId: row.clerkOrgId }));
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

  if (!isWorkspaceAutorunDue(workspace, now)) {
    return {
      ok: false,
      status: "not_due",
      reason: `nextAt=${workspace.visibilityAutorunNextAt?.toISOString() ?? "null"} lastAt=${workspace.visibilityAutorunLastAt?.toISOString() ?? "null"}`,
    };
  }

  const balance = roundUsd(Number(workspace.creditsBalanceUsd));
  if (!Number.isFinite(balance) || balance <= 0) {
    return {
      ok: false,
      status: "skipped",
      reason: `No credits (balance=${workspace.creditsBalanceUsd}).`,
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
    .select({ creditsBalanceUsd: workspaces.creditsBalanceUsd })
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);
  let creditsBalance = roundUsd(Number(rows[0]?.creditsBalanceUsd));
  if (!Number.isFinite(creditsBalance) || creditsBalance <= 0) {
    return { completedRuns: 0 };
  }

  const pendingEngines = await enginesStillNeeded(input);
  const alreadyDone = ENGINES.length - pendingEngines.length;
  if (pendingEngines.length === 0) {
    return { completedRuns: alreadyDone };
  }

  let completedRuns = 0;
  let chargeChain: Promise<void> = Promise.resolve();
  const enqueueCharge = (amountUsd: number): Promise<void> => {
    chargeChain = chargeChain.then(async () => {
      creditsBalance = roundUsd(creditsBalance - amountUsd);
      await db
        .update(workspaces)
        .set({ creditsBalanceUsd: creditsBalance.toFixed(6) })
        .where(eq(workspaces.id, input.workspaceId));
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
    if (!isRateLimitError(result.reason)) throw result.reason;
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

/** Advance schedule after at least one run persisted. */
export async function finalizeVisibilityAutorun(input: {
  workspaceId: string;
  cadence: ScheduleCadence;
  nowIso: string;
  completedRuns: number;
}): Promise<AutorunWorkspaceResult> {
  if (input.completedRuns === 0) {
    return {
      workspaceId: input.workspaceId,
      status: "skipped",
      reason: "No runs persisted.",
    };
  }

  const now = new Date(input.nowIso);
  const { lastAt, nextAt } = scheduleAfterAutorun(input.cadence, now);
  const db = getAdminDb();
  await db
    .update(workspaces)
    .set({
      visibilityAutorunLastAt: lastAt,
      visibilityAutorunNextAt: nextAt,
    })
    .where(eq(workspaces.id, input.workspaceId));

  return { workspaceId: input.workspaceId, status: "ran" };
}

/** Run one org's visibility sample in a single invocation (cron / manual). */
export async function runVisibilityAutorunForWorkspace(
  workspaceId: string,
  now: Date = new Date(),
): Promise<AutorunWorkspaceResult> {
  const prepared = await prepareVisibilityAutorun(workspaceId, now);
  if (!prepared.ok) {
    return {
      workspaceId,
      status: prepared.status,
      reason: prepared.reason,
    };
  }

  let completedRuns = 0;
  for (const prompt of prepared.prompts) {
    const result = await runVisibilityAutorunPrompt({
      workspaceId: prepared.workspaceId,
      sampleId: prepared.sampleId,
      prompt,
      brand: prepared.brand,
    });
    completedRuns += result.completedRuns;
    if (result.completedRuns === 0) break;
  }

  return finalizeVisibilityAutorun({
    workspaceId: prepared.workspaceId,
    cadence: prepared.cadence,
    nowIso: prepared.nowIso,
    completedRuns,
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
