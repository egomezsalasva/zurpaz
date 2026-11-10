import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import { type BrandSettings, DEFAULT_BRAND } from "@/lib/brand-fields";
import { roundUsd } from "@/lib/cost";
import { getAdminDb } from "@/lib/db/admin";
import { prompts, runs, workspaces, type Workspace } from "@/lib/db/schema";
import { executeEngineRun } from "@/lib/execute-run";
import { isLanguage, type Prompt } from "@/lib/prompt-fields";
import { ENGINES, type Run } from "@/lib/run-fields";
import { isAutorunDue, isScheduleCadence } from "@/lib/visibility-autorun";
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

/** Due workspaces for the dispatcher (IDs only). */
export async function listDueVisibilityAutorunWorkspaces(
  now: Date = new Date(),
): Promise<DueWorkspaceRef[]> {
  const db = getAdminDb();
  const due = await db
    .select({
      id: workspaces.id,
      clerkOrgId: workspaces.clerkOrgId,
    })
    .from(workspaces)
    .where(
      or(
        isNull(workspaces.visibilityAutorunNextAt),
        lte(workspaces.visibilityAutorunNextAt, now),
      ),
    )
    .orderBy(asc(workspaces.visibilityAutorunNextAt))
    .limit(MAX_DISPATCH_PER_TICK);
  return due;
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

  if (!isAutorunDue(workspace.visibilityAutorunNextAt, now)) {
    return { workspaceId, status: "not_due" };
  }

  try {
    const ran = await autorunWorkspaceSample(workspace, now);
    return {
      workspaceId,
      status: ran ? "ran" : "skipped",
      reason: ran ? undefined : "No active prompts or credits.",
    };
  } catch (error) {
    const cadence = isScheduleCadence(workspace.visibilitySchedule)
      ? workspace.visibilitySchedule
      : "daily";
    const { nextAt } = scheduleAfterAutorun(cadence, now);
    await db
      .update(workspaces)
      .set({ visibilityAutorunNextAt: nextAt })
      .where(eq(workspaces.id, workspace.id));
    throw error;
  }
}

async function autorunWorkspaceSample(
  workspace: Workspace,
  now: Date,
): Promise<boolean> {
  const db = getAdminDb();
  const cadence = isScheduleCadence(workspace.visibilitySchedule)
    ? workspace.visibilitySchedule
    : "daily";

  const balance = roundUsd(Number(workspace.creditsBalanceUsd));
  if (balance <= 0) {
    const { nextAt } = scheduleAfterAutorun(cadence, now);
    await db
      .update(workspaces)
      .set({ visibilityAutorunNextAt: nextAt })
      .where(eq(workspaces.id, workspace.id));
    return false;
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
    const { nextAt } = scheduleAfterAutorun(cadence, now);
    await db
      .update(workspaces)
      .set({ visibilityAutorunNextAt: nextAt })
      .where(eq(workspaces.id, workspace.id));
    return false;
  }

  const brand = brandFromWorkspace(workspace);
  const sampleId = randomUUID();
  let creditsBalance = balance;

  outer: for (const prompt of activePrompts) {
    for (const engine of ENGINES) {
      if (creditsBalance <= 0) break outer;
      await executeEngineRun({
        prompt,
        engine,
        sampleId,
        brand,
        persist: async (run) => {
          await insertAdminRun(workspace.id, run);
        },
        onCharge: async (amountUsd) => {
          creditsBalance = roundUsd(creditsBalance - amountUsd);
          await db
            .update(workspaces)
            .set({ creditsBalanceUsd: creditsBalance.toFixed(6) })
            .where(eq(workspaces.id, workspace.id));
        },
      });
    }
  }

  const { lastAt, nextAt } = scheduleAfterAutorun(cadence, now);
  await db
    .update(workspaces)
    .set({
      visibilityAutorunLastAt: lastAt,
      visibilityAutorunNextAt: nextAt,
    })
    .where(eq(workspaces.id, workspace.id));

  return true;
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
  if (!isLanguage(row.language)) return null;
  return {
    id: row.id,
    text: row.text,
    country: row.country,
    language: row.language,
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
