import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { type BrandSettings, DEFAULT_BRAND } from "@/lib/brand-fields";
import { roundUsd } from "@/lib/cost";
import { getAdminDb } from "@/lib/db/admin";
import { prompts, runs, type Workspace, workspaces } from "@/lib/db/schema";
import { executeEngineRun } from "@/lib/execute-run";
import { isLanguage, type Prompt } from "@/lib/prompt-fields";
import { ENGINES, type Run } from "@/lib/run-fields";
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

type SampleOutcome = { ok: true } | { ok: false; reason: string };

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

/** Run one org's visibility sample in its own invocation. */
export async function runVisibilityAutorunForWorkspace(
  workspaceId: string,
  now: Date = new Date(),
): Promise<AutorunWorkspaceResult> {
  const db = getAdminDb();
  const rows = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const workspace = rows[0];
  if (!workspace) {
    return {
      workspaceId,
      status: "skipped",
      reason: "Workspace not found.",
    };
  }

  if (!isWorkspaceAutorunDue(workspace, now)) {
    return {
      workspaceId,
      status: "not_due",
      reason: `nextAt=${workspace.visibilityAutorunNextAt?.toISOString() ?? "null"} lastAt=${workspace.visibilityAutorunLastAt?.toISOString() ?? "null"}`,
    };
  }

  const outcome = await autorunWorkspaceSample(workspace, now);
  if (outcome.ok) {
    return { workspaceId, status: "ran" };
  }
  return {
    workspaceId,
    status: "skipped",
    reason: outcome.reason,
  };
}

async function autorunWorkspaceSample(
  workspace: Workspace,
  now: Date,
): Promise<SampleOutcome> {
  const db = getAdminDb();
  const cadence = isScheduleCadence(workspace.visibilitySchedule)
    ? workspace.visibilitySchedule
    : "daily";

  const balance = roundUsd(Number(workspace.creditsBalanceUsd));
  if (!Number.isFinite(balance) || balance <= 0) {
    return {
      ok: false,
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
      reason: `No runnable prompts (active=${promptRows.length}, validLanguage=${activePrompts.length}).`,
    };
  }

  const brand = brandFromWorkspace(workspace);
  const sampleId = randomUUID();
  let creditsBalance = balance;
  let completedRuns = 0;
  let chargeChain: Promise<void> = Promise.resolve();

  const enqueueCharge = (amountUsd: number): Promise<void> => {
    chargeChain = chargeChain.then(async () => {
      creditsBalance = roundUsd(creditsBalance - amountUsd);
      await db
        .update(workspaces)
        .set({ creditsBalanceUsd: creditsBalance.toFixed(6) })
        .where(eq(workspaces.id, workspace.id));
    });
    return chargeChain;
  };

  for (const prompt of activePrompts) {
    if (creditsBalance <= 0) break;
    // Run all engines for this prompt together so a full sample fits in
    // the worker maxDuration (sequential engines often exceed 5 minutes).
    await Promise.all(
      ENGINES.map((engine) =>
        executeEngineRun({
          prompt,
          engine,
          sampleId,
          brand,
          persist: async (run) => {
            await insertAdminRun(workspace.id, run);
            completedRuns += 1;
          },
          onCharge: enqueueCharge,
        }),
      ),
    );
  }

  await chargeChain;

  if (completedRuns === 0) {
    return {
      ok: false,
      reason: `No runs persisted (prompts=${activePrompts.length}, balance=${balance}).`,
    };
  }

  const { lastAt, nextAt } = scheduleAfterAutorun(cadence, now);
  await db
    .update(workspaces)
    .set({
      visibilityAutorunLastAt: lastAt,
      visibilityAutorunNextAt: nextAt,
    })
    .where(eq(workspaces.id, workspace.id));

  return { ok: true };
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
  const value = workspace.brand;
  if (!value || typeof value !== "object") {
    return {
      companyName: DEFAULT_BRAND.companyName,
      productNames: [...DEFAULT_BRAND.productNames],
      domains: [...DEFAULT_BRAND.domains],
      competitors: [...DEFAULT_BRAND.competitors],
    };
  }
  return {
    companyName: typeof value.companyName === "string" ? value.companyName : "",
    productNames: Array.isArray(value.productNames)
      ? value.productNames.filter(
          (item): item is string => typeof item === "string",
        )
      : [],
    domains: Array.isArray(value.domains)
      ? value.domains.filter((item): item is string => typeof item === "string")
      : [],
    competitors: Array.isArray(value.competitors)
      ? value.competitors.filter(
          (item): item is string => typeof item === "string",
        )
      : [],
  };
}
