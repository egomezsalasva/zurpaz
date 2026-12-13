import { randomUUID } from "node:crypto";
import type { BrandSettings } from "@/lib/brand/brand-fields";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  insertTasks,
  readStore,
  saveBoardMeta,
} from "@/lib/recommendations/overall/board";
import { fallbackPlan } from "@/lib/recommendations/overall/fallback";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
} from "@/lib/recommendations/overall/fields";
import {
  askStrategy,
  askStrategyRevision,
  askTasksFromStrategy,
  type DraftTask,
  normalizeTitle,
} from "@/lib/recommendations/overall/llm";
import {
  discoveredSourcesForBrand,
  readDiscoveredSources,
} from "@/lib/recommendations/sources/competitor-source-discovery";
import {
  buildRecommendationSnapshot,
  combinedOpportunitySources,
} from "@/lib/recommendations/sources/recommendation-sources";
import type { Run } from "@/lib/runs/run-fields";
import { auditBrandSites, type SiteAudit } from "@/lib/site-audit";

export async function generateOverallPlan(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  runs: Run[];
  sampleId?: string;
  mode?: "expand" | "strategy";
}): Promise<OverallRecommendationBoard> {
  const mode = input.mode === "strategy" ? "strategy" : "expand";
  const snapshot = await buildRecommendationSnapshot(input);
  if (!snapshot) {
    throw new Error("Run visibility first so there is a sample to analyze.");
  }

  const existing = await readStore();
  const discovered = discoveredSourcesForBrand(
    await readDiscoveredSources(),
    input.brand,
  );
  const sourcesPreview = combinedOpportunitySources({
    runSources: snapshot.opportunitySources,
    discovered,
    limit: 24,
  }).slice(0, 16);
  const avoid = existing.tasks.map((task) => task.title);
  const siteAudits = await auditBrandSites(input.brand.domains).catch(
    () => [] as SiteAudit[],
  );
  const openTasks = existing.tasks.filter((task) => task.status === "open");

  const activePrompts = input.prompts.filter((prompt) => prompt.active);
  const strategyInput = {
    brand: input.brand,
    prompts: activePrompts,
    snapshot,
    sourcesPreview,
    openTasks,
    siteAudits,
  };

  if (mode === "strategy") {
    let summary: string;
    let plan: string;
    try {
      const generated = await askStrategy(strategyInput);
      summary = generated.summary;
      plan = generated.plan;
    } catch {
      const fallback = fallbackPlan(
        snapshot,
        sourcesPreview,
        avoid,
        siteAudits,
      );
      summary = fallback.summary;
      plan = fallback.plan;
    }

    const now = new Date().toISOString();
    await saveBoardMeta({
      summary,
      plan,
      updatedAt: now,
      lastSampleId: snapshot.sampleId,
      sourcesPreview,
    });
    return readStore();
  }

  // Expand: strategy first (why/plan), then concrete tasks that implement it.
  let summary = existing.summary.trim();
  let plan = existing.plan.trim() || existing.summary.trim();
  let drafts: DraftTask[];
  try {
    if (!plan) {
      const generated = await askStrategy(strategyInput);
      summary = generated.summary;
      plan = generated.plan;
    }
    drafts = await askTasksFromStrategy({
      brand: input.brand,
      prompts: activePrompts,
      snapshot,
      sourcesPreview,
      avoidTitles: avoid,
      siteAudits,
      strategy: plan,
      summary,
    });
  } catch {
    const fallback = fallbackPlan(snapshot, sourcesPreview, avoid, siteAudits);
    if (!summary) summary = fallback.summary;
    if (!plan) plan = fallback.plan;
    drafts = fallback.tasks;
  }

  const now = new Date().toISOString();
  const known = new Set(
    existing.tasks.map((task) => normalizeTitle(task.title)),
  );
  const additions: RecommendationTask[] = [];
  for (const draft of drafts.slice(0, 10)) {
    const key = normalizeTitle(draft.title);
    if (known.has(key)) continue;
    known.add(key);
    additions.push({
      id: randomUUID(),
      title: draft.title,
      why: draft.why,
      action: draft.action,
      priority: draft.priority,
      category: draft.category,
      status: "open",
      createdAt: now,
      updatedAt: now,
      sampleId: snapshot.sampleId,
    });
  }

  await saveBoardMeta({
    summary,
    plan,
    updatedAt: now,
    lastSampleId: snapshot.sampleId,
    sourcesPreview,
  });
  if (additions.length > 0) {
    await insertTasks(additions);
  }
  return readStore();
}

export async function reviseOverallStrategy(input: {
  prompt: string;
}): Promise<OverallRecommendationBoard> {
  const instruction = input.prompt.trim();
  if (!instruction) throw new Error("Provide a prompt to revise the strategy.");

  const existing = await readStore();
  const currentPlan = existing.plan.trim() || existing.summary.trim();
  if (!currentPlan) {
    throw new Error("Generate a strategy first, then revise it with a prompt.");
  }

  const openTasks = existing.tasks.filter((task) => task.status === "open");
  let summary = existing.summary;
  let plan = currentPlan;
  try {
    const revised = await askStrategyRevision({
      currentSummary: existing.summary,
      currentPlan,
      prompt: instruction,
      openTasks,
    });
    summary = revised.summary;
    plan = revised.plan;
  } catch {
    // Keep a light local revision note if the model call fails.
    plan = `${currentPlan}\n\nRevision note: ${instruction}`;
  }

  const now = new Date().toISOString();
  await saveBoardMeta({
    summary,
    plan,
    updatedAt: now,
    lastSampleId: existing.lastSampleId,
    sourcesPreview: existing.sourcesPreview,
  });
  return readStore();
}
