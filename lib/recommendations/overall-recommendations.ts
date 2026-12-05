import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { type BrandSettings, competitorNames } from "@/lib/brand/brand-fields";
import { getDb } from "@/lib/db";
import {
  type RecommendationTaskRow,
  recommendationTasks,
  workspaces,
} from "@/lib/db/schema";
import { closeGitlabIssue } from "@/lib/gitlab/gitlab";
import { GITLAB_ENABLED } from "@/lib/gitlab/gitlab-feature";
import { CHATGPT_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  discoveredSourcesForBrand,
  readDiscoveredSources,
} from "@/lib/recommendations/competitor-source-discovery";
import type {
  OverallRecommendationBoard,
  OverallRecommendationBoardMeta,
  RecommendationTask,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "@/lib/recommendations/overall-recommendation-fields";
import { TASK_CATEGORIES } from "@/lib/recommendations/overall-recommendation-fields";
import {
  buildRecommendationSnapshot,
  combinedOpportunitySources,
  isMaterialCompetitorGap,
  isMaterialVisibilityGap,
  MATERIAL_ENGINE_GAP_PP,
  type OpportunitySource,
  type RecommendationSnapshot,
  type WeakestEngine,
} from "@/lib/recommendations/recommendation-sources";
import type { Run } from "@/lib/runs/run-fields";
import { ENGINES, engineLabel } from "@/lib/runs/run-fields";
import {
  auditBrandSites,
  formatSiteAuditsForPrompt,
  type SiteAudit,
} from "@/lib/site-audit";
import { formatShare } from "@/lib/visibility/visibility";
import { withWorkspace } from "@/lib/workspace/workspace";

export type {
  OverallRecommendationBoard,
  RecommendationTask,
  TaskCategory,
  TaskGitlabLink,
  TaskPriority,
  TaskStatus,
} from "@/lib/recommendations/overall-recommendation-fields";

type DraftTask = {
  title: string;
  why: string;
  action: string;
  priority: TaskPriority;
  category: TaskCategory;
};

export async function readOverallBoard(): Promise<OverallRecommendationBoard | null> {
  const board = await readStore();
  if (board.tasks.length === 0 && !board.summary.trim()) return null;
  return board;
}

export async function generateOverallPlan(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  runs: Run[];
  sampleId?: string;
  mode?: "expand" | "strategy";
}): Promise<OverallRecommendationBoard> {
  const mode = input.mode === "strategy" ? "strategy" : "expand";
  const snapshot = buildRecommendationSnapshot(input);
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

export async function updateOverallTaskStatus(input: {
  id: string;
  status: TaskStatus;
  source?: "local" | "gitlab";
}): Promise<OverallRecommendationBoard> {
  const source = input.source ?? "local";
  const existing = await requireTask(input.id);
  const linkedGitlab = existing.gitlab;
  const now = new Date().toISOString();
  const closedFromGitlab =
    input.status === "open"
      ? false
      : source === "gitlab" &&
        (input.status === "done" || input.status === "closed");

  await updateTaskRow(input.id, {
    status: input.status,
    updatedAt: now,
    closedFromGitlab,
  });
  await touchBoardUpdatedAt(now);

  if (
    GITLAB_ENABLED &&
    source === "local" &&
    linkedGitlab &&
    (input.status === "done" || input.status === "closed")
  ) {
    try {
      await closeGitlabIssue({
        projectId: linkedGitlab.projectId,
        issueIid: linkedGitlab.issueIid,
      });
    } catch {
      // Local status already updated; GitLab close can be retried later.
    }
  }

  return readStore();
}

export async function updateOverallTaskContent(input: {
  id: string;
  title: string;
  why: string;
  action: string;
}): Promise<OverallRecommendationBoard> {
  const title = input.title.trim();
  const why = input.why.trim();
  const action = input.action.trim();
  if (!title || !why || !action) {
    throw new Error("Title, why, and action are required.");
  }

  await requireTask(input.id);
  const now = new Date().toISOString();
  await updateTaskRow(input.id, { title, why, action, updatedAt: now });
  await touchBoardUpdatedAt(now);
  return readStore();
}

export async function linkOverallTaskGitlab(input: {
  id: string;
  gitlab: {
    projectId: number;
    issueIid: number;
    webUrl: string;
  };
}): Promise<OverallRecommendationBoard> {
  await requireTask(input.id);
  const now = new Date().toISOString();
  await updateTaskRow(input.id, {
    gitlab: {
      projectId: input.gitlab.projectId,
      issueIid: input.gitlab.issueIid,
      webUrl: input.gitlab.webUrl,
    },
    updatedAt: now,
  });
  await touchBoardUpdatedAt(now);
  return readStore();
}

export async function unlinkOverallTaskGitlab(input: {
  id: string;
}): Promise<OverallRecommendationBoard> {
  await requireTask(input.id);
  const now = new Date().toISOString();
  await updateTaskRow(input.id, { gitlab: null, updatedAt: now });
  await touchBoardUpdatedAt(now);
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

const STRATEGY_SHAPE =
  '{"summary":"1-2 sentences","plan":"exactly 2 short paragraphs as plain text with \\n\\n between them"}';

const STRATEGY_RULES = [
  "Strategy is a tight plan of priorities and causal WHY — not a restatement of task titles.",
  "Exactly 2 paragraphs. No fluff, no throat-clearing, no success-criteria padding.",
  "Paragraph 1: diagnosis in this order — (1) competitive share vs rivals on the weakest engine, (2) brand visibility by engine, (3) weak prompts and citation gaps.",
  `When the evidence marks a material competitor gap on the weakest engine (brand ≤ −${MATERIAL_ENGINE_GAP_PP}pp vs top rival), paragraph 1 MUST name that engine and the leading competitor.`,
  `If competitor gaps are near-parity but visibility lags by ≥ ${MATERIAL_ENGINE_GAP_PP}pp vs the best engine, diagnose the visibility-weak engine second — do not invent a competitor crisis.`,
  `When both competitor and visibility gaps are small (< ${MATERIAL_ENGINE_GAP_PP}pp), note near-parity briefly — do not invent an engine crisis.`,
  "Paragraph 2: ordered priorities and WHY that sequence (competitors first, then visibility, then hosts/prompts/site pages).",
  "When open tasks exist, fold their WHY into those two paragraphs — do not paraphrase the task list.",
  "Do NOT invent concrete task titles, URLs, or checklists in the strategy. Tasks are created separately after the strategy.",
].join(" ");

async function askStrategy(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  snapshot: RecommendationSnapshot;
  sourcesPreview: OpportunitySource[];
  openTasks: RecommendationTask[];
  siteAudits: SiteAudit[];
}): Promise<{ summary: string; plan: string }> {
  const instruction = [
    "You are an AEO (answer engine optimization) strategist.",
    "Write the Strategy first: a concise plan that explains the WHY of the work, grounded in the evidence below.",
    STRATEGY_RULES,
    "Return JSON only with this shape:",
    STRATEGY_SHAPE,
    "summary: 1-2 sentences on the visibility situation and the strategic bet.",
    "plan: exactly 2 short paragraphs — diagnosis, then priorities + WHY. No filler.",
    `Open tasks (explain WHY they fit; do not rewrite them as the plan):\n- ${
      input.openTasks
        .slice(0, 20)
        .map(
          (task) =>
            `${task.title} [${task.category}/${task.priority}] — ${task.why}`,
        )
        .join("\n- ") ||
      "(none yet — write the priority plan and WHY from evidence alone)"
    }`,
    evidenceBlock(input),
  ].join("\n");

  const text = await askModel(instruction);
  return parseStrategyJson(text);
}

async function askTasksFromStrategy(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  snapshot: RecommendationSnapshot;
  sourcesPreview: OpportunitySource[];
  avoidTitles: string[];
  siteAudits: SiteAudit[];
  strategy: string;
  summary: string;
}): Promise<DraftTask[]> {
  const weakest = input.snapshot.weakestEngine;
  const materialCompetitor =
    weakest !== null && isMaterialCompetitorGap(weakest);
  const materialVisibility =
    weakest !== null && isMaterialVisibilityGap(weakest);
  const instruction = [
    "You are an AEO (answer engine optimization) operator.",
    "The Strategy below is already decided. Derive concrete tasks that implement it.",
    "Do NOT rewrite the strategy. Do NOT invent a parallel plan. Every task must clearly implement a priority already justified in the strategy.",
    "Each task why must state the causal reason from the strategy/evidence (not a paraphrase of the title).",
    "Tasks must be concrete — name a specific URL, host, prompt, or content action. No generic SEO advice.",
    "action may use light Markdown (links, bold, lists) when it helps readability.",
    "Include at least 2–4 tasks grounded in the site audit when pages were available.",
    materialCompetitor
      ? `At least 2 tasks MUST explicitly target ${engineLabel(weakest.engine)} competitive gaps vs ${weakest.bestCompetitor ?? "top competitors"} using that engine's weak prompts and/or citation hosts; name ${engineLabel(weakest.engine)} and the competitor in each task's why.`
      : materialVisibility
        ? `At least 2 tasks MUST explicitly target ${engineLabel(weakest.engine)} brand visibility using that engine's weak prompts and/or citation hosts; name ${engineLabel(weakest.engine)} in each task's why.`
        : "Engine competitive share and visibility are near-parity or unknown — do not invent engine-specific tasks.",
    "Do NOT repeat or rephrase any task in the avoid list — those are already open, done, or closed.",
    "Return JSON only with this shape:",
    '{"tasks":[{"title":"...","why":"...","action":"...","priority":"high|medium|low","category":"web|docs|content|listings|prompts"}]}',
    "Return 6 to 10 new tasks. priority must be high, medium, or low.",
    "category must be one of: web (third-party sites/citations), docs (documentation sites), content (first-party marketing/product pages), listings (directories/reviews), prompts (prompt-specific visibility).",
    `Strategy summary:\n${input.summary || "(none)"}`,
    `Strategy plan:\n${input.strategy}`,
    `Avoid suggesting these existing tasks:\n- ${input.avoidTitles.slice(0, 40).join("\n- ") || "(none)"}`,
    evidenceBlock(input),
  ].join("\n");

  const text = await askModel(instruction);
  return parseTasksJson(text);
}

async function askStrategyRevision(input: {
  currentSummary: string;
  currentPlan: string;
  prompt: string;
  openTasks: RecommendationTask[];
}): Promise<{ summary: string; plan: string }> {
  const instruction = [
    "You are an AEO (answer engine optimization) strategist.",
    "Revise the existing Strategy according to the user's prompt.",
    STRATEGY_RULES,
    "Keep continuity with the current strategy unless the prompt asks for a major redirect.",
    "Apply the prompt as an edit instruction: shorten, expand, re-prioritize, change emphasis, etc.",
    "Return JSON only with this shape:",
    STRATEGY_SHAPE,
    `User prompt:\n${input.prompt}`,
    `Current summary:\n${input.currentSummary || "(none)"}`,
    `Current strategy:\n${input.currentPlan}`,
    `Open tasks (use only to keep WHY accurate; do not turn the strategy into a task dump):\n- ${
      input.openTasks
        .slice(0, 20)
        .map(
          (task) =>
            `${task.title} [${task.category}/${task.priority}] — ${task.why}`,
        )
        .join("\n- ") || "(none)"
    }`,
  ].join("\n");

  const text = await askModel(instruction);
  return parseStrategyJson(text);
}

function evidenceBlock(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  snapshot: RecommendationSnapshot;
  sourcesPreview: OpportunitySource[];
  siteAudits: SiteAudit[];
}): string {
  return [
    `Company name: ${input.brand.companyName.trim() || "unknown"}`,
    `Product names: ${input.brand.productNames.join(", ") || "none"}`,
    `Brand domains: ${input.brand.domains.join(", ") || "unknown"}`,
    `Competitors: ${competitorNames(input.brand).join(", ") || "unknown"}`,
    `Sample id: ${input.snapshot.sampleId}`,
    `Overall visibility: ${formatShare(input.snapshot.overall)} (${input.snapshot.overall.mentioned}/${input.snapshot.overall.total})`,
    `By engine: ${ENGINES.map((engine) => `${engineLabel(engine)} ${formatShare(input.snapshot.byEngine[engine])}`).join("; ")}`,
    formatWeakestEngineEvidence(input.snapshot),
    `Entity shares: ${input.snapshot.entityShares.map((row) => `${row.name} ${row.share}`).join("; ") || "none"}`,
    `Weak prompts (lowest mention rate): ${input.snapshot.weakPrompts.map((row) => `"${row.text}" ${row.share}`).join(" | ") || "none"}`,
    `Opportunity sources (competitors cited, brand absent): ${input.sourcesPreview.map((row) => `${row.host} (competitorHits=${row.competitorMentions}; competitors=${row.competitors.join(", ") || "unknown"})`).join("; ") || "none"}`,
    `Active prompts (${input.prompts.length}): ${input.prompts
      .map((prompt) => prompt.text)
      .slice(0, 20)
      .join(" | ")}`,
    `First-party site audit:\n${formatSiteAuditsForPrompt(input.siteAudits)}`,
  ].join("\n");
}

function formatWeakestEngineEvidence(snapshot: RecommendationSnapshot): string {
  const weakest = snapshot.weakestEngine;
  if (!weakest) return "Weakest engine: none (no ok engine answers).";

  const label = engineLabel(weakest.engine);
  const bestLabel = engineLabel(weakest.bestEngine);
  const competitorMaterial = isMaterialCompetitorGap(weakest);
  const visibilityMaterial = isMaterialVisibilityGap(weakest);
  const competitorLine =
    weakest.bestCompetitor !== null
      ? competitorMaterial
        ? `Competitor gap (material): on ${label}, brand ${weakest.share} vs ${weakest.bestCompetitor} ${weakest.bestCompetitorShare} (${weakest.competitorGapPp}pp)`
        : `Competitor gap (near-parity): on ${label}, brand ${weakest.share} vs ${weakest.bestCompetitor} ${weakest.bestCompetitorShare} (${weakest.competitorGapPp}pp)`
      : `Competitor gap: none (no competitors configured)`;
  const visibilityLine = visibilityMaterial
    ? `Visibility gap (material): ${label} ${weakest.share} (${weakest.mentioned}/${weakest.total}); ${weakest.gapVsBestPp}pp behind ${bestLabel} ${weakest.bestShare}`
    : `Visibility gap (near-parity): ${label} ${weakest.share} (${weakest.mentioned}/${weakest.total}); ${weakest.gapVsBestPp}pp behind ${bestLabel} ${weakest.bestShare}`;
  const prompts =
    weakest.weakPrompts.length > 0
      ? weakest.weakPrompts
          .map((row) => `"${row.text}" ${row.share}`)
          .join(" | ")
      : "none";
  const sources =
    weakest.opportunitySources.length > 0
      ? weakest.opportunitySources
          .slice(0, 12)
          .map(
            (row) =>
              `${row.host} (competitorHits=${row.competitorMentions}; competitors=${row.competitors.join(", ") || "unknown"})`,
          )
          .join("; ")
      : "none";
  return [
    `Weakest engine (ranked by competitor gap, then visibility): ${label}`,
    competitorLine,
    visibilityLine,
    `Weak prompts on ${label}: ${prompts}`,
    `Citation gaps on ${label} runs: ${sources}`,
  ].join("\n");
}

function materialEngineFocus(
  weakest: WeakestEngine | null,
): "competitor" | "visibility" | null {
  if (!weakest) return null;
  if (isMaterialCompetitorGap(weakest)) return "competitor";
  if (isMaterialVisibilityGap(weakest)) return "visibility";
  return null;
}

async function askModel(instruction: string): Promise<string> {
  const key = process.env.OPENAI_KEY;
  if (!key) throw new Error("OPENAI_KEY is not set.");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: CHATGPT_MODEL,
      input: instruction,
      store: false,
      reasoning: { effort: "none" },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Recommendation request failed (${response.status}).`);
  }
  const parsed: unknown = JSON.parse(raw);
  return extractOutputText(parsed);
}

function parseTasksJson(text: string): DraftTask[] {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1]?.trim() ?? trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Tasks JSON missing.");
  const parsed: unknown = JSON.parse(body.slice(start, end + 1));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Tasks JSON invalid.");
  }
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.tasks)) throw new Error("Tasks array missing.");
  const tasks = record.tasks
    .map(readDraftTask)
    .filter((task): task is DraftTask => task !== null)
    .slice(0, 10);
  if (tasks.length === 0) throw new Error("No valid tasks returned.");
  return tasks;
}

function parseStrategyJson(text: string): { summary: string; plan: string } {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1]?.trim() ?? trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Strategy JSON missing.");
  const parsed: unknown = JSON.parse(body.slice(start, end + 1));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Strategy JSON invalid.");
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.summary !== "string" || !record.summary.trim()) {
    throw new Error("Strategy summary missing.");
  }
  const summary = record.summary.trim();
  const plan =
    typeof record.plan === "string" && record.plan.trim()
      ? record.plan.trim()
      : summary;
  return { summary, plan };
}

function readDraftTask(value: unknown): DraftTask | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.title !== "string" ||
    typeof row.why !== "string" ||
    typeof row.action !== "string"
  ) {
    return null;
  }
  const priority =
    row.priority === "high" ||
    row.priority === "medium" ||
    row.priority === "low"
      ? row.priority
      : "medium";
  const title = row.title.trim();
  const why = row.why.trim();
  const action = row.action.trim();
  if (!title || !why || !action) return null;
  const category = readCategory(row.category) ?? inferCategory(title, action);
  return { title, why, action, priority, category };
}

function readCategory(value: unknown): TaskCategory | null {
  if (typeof value !== "string") return null;
  return (TASK_CATEGORIES as readonly string[]).includes(value)
    ? (value as TaskCategory)
    : null;
}

function inferCategory(title: string, action: string): TaskCategory {
  const text = `${title} ${action}`.toLocaleLowerCase();
  if (
    text.includes("/docs") ||
    text.includes("docs.") ||
    text.includes("documentation")
  ) {
    return "docs";
  }
  if (
    text.includes("directory") ||
    text.includes("listing") ||
    text.includes("review site")
  ) {
    return "listings";
  }
  if (text.includes("prompt") || text.includes("coverage for"))
    return "prompts";
  if (
    text.includes("first-party") ||
    text.includes("marketing") ||
    text.includes("product page") ||
    text.includes("comparison")
  ) {
    return "content";
  }
  return "web";
}

function fallbackPlan(
  snapshot: RecommendationSnapshot,
  sources: OpportunitySource[],
  avoidTitles: string[],
  siteAudits: SiteAudit[],
): { summary: string; plan: string; tasks: DraftTask[] } {
  const avoid = new Set(avoidTitles.map(normalizeTitle));
  const visibility = formatShare(snapshot.overall);
  const weakest = snapshot.weakestEngine;
  const focus = materialEngineFocus(weakest);
  const materialWeakest = focus !== null;
  const weakestLabel = weakest ? engineLabel(weakest.engine) : null;
  const rival = weakest?.bestCompetitor ?? null;
  const engineHosts = materialWeakest
    ? weakest!.opportunitySources.slice(0, 3).map((row) => row.host)
    : [];
  const topHosts =
    engineHosts.length > 0
      ? engineHosts
      : sources.slice(0, 3).map((row) => row.host);
  const weak =
    (materialWeakest ? weakest!.weakPrompts[0] : null) ??
    snapshot.weakPrompts[0];
  const drafts: DraftTask[] = [];
  if (topHosts.length > 0) {
    drafts.push({
      title: `Pursue presence on ${topHosts[0]}`,
      why:
        focus === "competitor" && weakestLabel && rival
          ? `On ${weakestLabel}, ${rival} leads at ${weakest!.bestCompetitorShare} vs brand ${weakest!.share} (${weakest!.competitorGapPp}pp); this host already shows up in those answers without your brand.`
          : focus === "visibility" && weakestLabel
            ? `Competitors already appear in ${weakestLabel} answers that cite this source, while your brand does not (${weakestLabel} visibility is ${weakest!.share}, ${weakest!.gapVsBestPp}pp behind ${engineLabel(weakest!.bestEngine)}).`
            : "Competitors already appear in AI answers that cite this source, while your brand does not.",
      action: `Audit how competitors are represented on ${topHosts.join(", ")}, then pitch or publish content that earns equivalent citations${
        weakestLabel ? ` — especially for ${weakestLabel}` : ""
      }.`,
      priority: "high",
      category: "web",
    });
  }
  if (weak) {
    drafts.push({
      title:
        materialWeakest && weakestLabel
          ? `Lift ${weakestLabel} coverage for “${weak.text.slice(0, 80)}${weak.text.length > 80 ? "…" : ""}”`
          : `Improve coverage for “${weak.text.slice(0, 80)}${weak.text.length > 80 ? "…" : ""}”`,
      why:
        focus === "competitor" && weakestLabel && rival
          ? `On ${weakestLabel}, brand lags ${rival} (${weakest!.competitorGapPp}pp); this prompt’s brand rate is ${weak.share}.`
          : focus === "visibility" && weakestLabel
            ? `${weakestLabel} mention rate on this prompt is ${weak.share}; ${weakestLabel} overall is ${weakest!.share} vs ${engineLabel(weakest!.bestEngine)} ${weakest!.bestShare}.`
            : `Brand mention rate on this prompt is ${weak.share}.`,
      action:
        materialWeakest && weakestLabel
          ? `Publish a clear, quotable answer page aligned to this prompt’s wording so ${weakestLabel} can extract brand facts${
              rival ? ` against ${rival}` : ""
            }, and ensure competitor comparison details are easy to cite.`
          : "Publish a clear, quotable answer page aligned to this prompt’s wording and ensure competitor comparison facts are easy to extract.",
      priority: "high",
      category: "prompts",
    });
  }
  for (const audit of siteAudits) {
    const thin = audit.pages
      .filter((page) => page.wordCount > 0 && page.wordCount < 250)
      .slice(0, 2);
    for (const page of thin) {
      drafts.push({
        title: `Expand quotable content on ${page.url}`,
        why: `This first-party page is thin (~${page.wordCount} words), so answer engines have little to cite.`,
        action: `Add clear definitions, FAQs, and structured product facts on ${page.url} that map to weak visibility prompts.`,
        priority: "high",
        category: page.url.includes("docs.") ? "docs" : "content",
      });
    }
    const looksLikeDocs =
      audit.root.includes("docs.") || audit.root.includes("/docs");
    if (looksLikeDocs && audit.pages[0]) {
      const docsHome = audit.pages[0];
      drafts.push({
        title: `Add AI-readable FAQ on ${docsHome.url}`,
        why: "Docs are a primary citation source for product and category questions.",
        action: `Create or expand an FAQ on ${docsHome.url} answering common prompts in concise extractable blocks.`,
        priority: "high",
        category: "docs",
      });
    } else if (audit.pages[0]) {
      const marketing = audit.pages[0];
      drafts.push({
        title: `Publish competitor comparison content on ${marketing.url}`,
        why: "Marketing pages rarely give answer engines comparison tables they can quote.",
        action: `Add an alternatives/comparison section on ${audit.root} covering ${
          snapshot.entityShares
            .slice(1, 4)
            .map((row) => row.name)
            .join(", ") || "key competitors"
        } with factual diffs.`,
        priority: "medium",
        category: "content",
      });
    }
  }
  drafts.push({
    title: "Publish a comparison page against top competitors",
    why: "Answer engines often cite comparison and alternatives content when ranking vendors.",
    action: `Create an honest comparison covering ${
      snapshot.entityShares
        .slice(1, 4)
        .map((row) => row.name)
        .join(", ") || "key competitors"
    } with structured facts and citations.`,
    priority: "medium",
    category: "content",
  });
  const firstPartyRoots = siteAudits.map((audit) => audit.root);
  drafts.push({
    title: "Strengthen first-party pages for active prompts",
    why: `Overall visibility is ${visibility}; first-party pages that match prompt language are easier for engines to quote.`,
    action:
      firstPartyRoots.length > 0
        ? `Update ${firstPartyRoots.join(" and ")} with concise, extractable facts that map to your active prompts.`
        : "Add brand domains in Settings, then publish concise, extractable facts on first-party pages that map to your active prompts.",
    priority: "medium",
    category: "content",
  });
  drafts.push({
    title: "Expand authoritative listings and reviews",
    why: "Independent listings show up as citations when models recommend vendors.",
    action:
      "Identify directories and review sites already cited in your sample answers and submit accurate brand profiles.",
    priority: "low",
    category: "listings",
  });
  const tasks = drafts
    .filter((task) => !avoid.has(normalizeTitle(task.title)))
    .slice(0, 10);
  const summary =
    focus === "competitor" && weakestLabel && rival
      ? `Visibility ${visibility} across ${snapshot.okCount} answers — on ${weakestLabel}, brand ${weakest!.share} trails ${rival} ${weakest!.bestCompetitorShare} (${weakest!.competitorGapPp}pp); close that competitive gap first.`
      : focus === "visibility" && weakestLabel
        ? `Visibility ${visibility} across ${snapshot.okCount} answers — ${weakestLabel} lags at ${weakest!.share} (${weakest!.gapVsBestPp}pp behind ${engineLabel(weakest!.bestEngine)}); close that engine’s citation and prompt gaps.`
        : `Visibility ${visibility} across ${snapshot.okCount} answers — close citation gaps and lift weak prompts.`;
  const competitorLeaders = snapshot.entityShares
    .slice(1, 4)
    .map((row) => row.name)
    .join(", ");
  const plan = [
    `Visibility is ${visibility} across ${snapshot.okCount} answers${
      focus === "competitor" && weakestLabel && rival
        ? `; on ${weakestLabel}, ${rival} leads ${weakest!.bestCompetitorShare} vs brand ${weakest!.share} (${weakest!.competitorGapPp}pp)`
        : focus === "visibility" && weakestLabel
          ? `; ${weakestLabel} is the visibility-weak engine at ${weakest!.share} (${weakest!.gapVsBestPp}pp behind ${engineLabel(weakest!.bestEngine)} ${weakest!.bestShare})`
          : weak
            ? `; weakest coverage is “${weak.text.slice(0, 90)}${weak.text.length > 90 ? "…" : ""}” (${weak.share})`
            : ""
    }. Competitors win citations more often than the brand, so the bet is closing gaps engines already use — not broad SEO.`,
    [
      focus === "competitor" && weakestLabel && rival
        ? `Prioritize beating ${rival} on ${weakestLabel} via that engine’s weak prompts and citation hosts${
            topHosts.length > 0 ? ` (${topHosts.join(", ")})` : ""
          }.`
        : focus === "visibility" && weakestLabel
          ? `Prioritize lifting ${weakestLabel} visibility via its weak prompts and citation hosts${
              topHosts.length > 0 ? ` (${topHosts.join(", ")})` : ""
            }.`
          : topHosts.length > 0
            ? `Prioritize presence on ${topHosts.join(", ")} because competitors appear there and the brand does not.`
            : "Prioritize answer-ready first-party pages until discovery fills the citation map.",
      siteAudits.length > 0
        ? "Expand thin docs/marketing URLs so models have verifiable product facts to quote."
        : "Add brand domains and publish clear product facts on first-party pages that map to your active prompts.",
      competitorLeaders
        ? `Then ship comparison and listings coverage against ${competitorLeaders}, which already show up in answers.`
        : "Then ship comparison and listings coverage on sources already cited in answers.",
    ].join(" "),
  ].join("\n\n");
  return {
    summary,
    plan,
    tasks:
      tasks.length > 0
        ? tasks
        : [
            {
              title: `Refresh AEO coverage for sample ${snapshot.sampleId.slice(0, 8)}`,
              why: "Existing tasks are already archived or open; add a fresh sample-specific follow-up.",
              action:
                "Review the latest opportunity sources and pick one new domain or weak prompt not covered by archived work.",
              priority: "medium",
              category: "web",
            },
          ],
  };
}

function normalizeTitle(title: string): string {
  return title.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function extractOutputText(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.output)) return "";
  const parts: string[] = [];
  for (const item of record.output) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    if (row.type !== "message" || !Array.isArray(row.content)) continue;
    for (const block of row.content) {
      if (typeof block !== "object" || block === null) continue;
      const content = block as Record<string, unknown>;
      if (content.type === "output_text" && typeof content.text === "string") {
        parts.push(content.text);
      }
    }
  }
  return parts.join("\n").trim();
}

async function readStore(): Promise<OverallRecommendationBoard> {
  return withWorkspace(async ({ workspace }) => {
    const meta = normalizeBoardMeta(workspace.recommendationBoard);
    const db = getDb();
    const rows = await db
      .select()
      .from(recommendationTasks)
      .where(eq(recommendationTasks.workspaceId, workspace.id))
      .orderBy(asc(recommendationTasks.createdAt));
    return {
      ...meta,
      tasks: rows.map(toRecommendationTask),
    };
  });
}

async function saveBoardMeta(
  meta: OverallRecommendationBoardMeta,
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await db
      .update(workspaces)
      .set({ recommendationBoard: meta })
      .where(eq(workspaces.id, workspace.id));
  });
}

async function touchBoardUpdatedAt(updatedAt: string): Promise<void> {
  const board = await readStore();
  await saveBoardMeta({
    summary: board.summary,
    plan: board.plan,
    updatedAt,
    lastSampleId: board.lastSampleId,
    sourcesPreview: board.sourcesPreview,
  });
}

async function insertTasks(tasks: RecommendationTask[]): Promise<void> {
  if (tasks.length === 0) return;
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await db.insert(recommendationTasks).values(
      tasks.map((task) => ({
        id: task.id,
        workspaceId: workspace.id,
        title: task.title,
        why: task.why,
        action: task.action,
        priority: task.priority,
        category: task.category,
        status: task.status,
        createdAt: new Date(task.createdAt),
        updatedAt: new Date(task.updatedAt),
        sampleId: task.sampleId,
        gitlab: task.gitlab ?? null,
        closedFromGitlab: task.closedFromGitlab === true,
      })),
    );
  });
}

async function requireTask(id: string): Promise<RecommendationTask> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(recommendationTasks)
      .where(
        and(
          eq(recommendationTasks.id, id),
          eq(recommendationTasks.workspaceId, workspace.id),
        ),
      )
      .limit(1);
    if (!rows[0]) throw new Error("That task was not found.");
    return toRecommendationTask(rows[0]);
  });
}

async function updateTaskRow(
  id: string,
  patch: {
    title?: string;
    why?: string;
    action?: string;
    status?: TaskStatus;
    updatedAt: string;
    gitlab?: RecommendationTask["gitlab"] | null;
    closedFromGitlab?: boolean;
  },
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const values: Record<string, unknown> = {
      updatedAt: new Date(patch.updatedAt),
    };
    if (patch.title !== undefined) values.title = patch.title;
    if (patch.why !== undefined) values.why = patch.why;
    if (patch.action !== undefined) values.action = patch.action;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.gitlab !== undefined) values.gitlab = patch.gitlab;
    if (patch.closedFromGitlab !== undefined) {
      values.closedFromGitlab = patch.closedFromGitlab;
    }
    const updated = await db
      .update(recommendationTasks)
      .set(values)
      .where(
        and(
          eq(recommendationTasks.id, id),
          eq(recommendationTasks.workspaceId, workspace.id),
        ),
      )
      .returning({ id: recommendationTasks.id });
    if (!updated[0]) throw new Error("That task was not found.");
  });
}

function toRecommendationTask(row: RecommendationTaskRow): RecommendationTask {
  const status =
    row.status === "open" || row.status === "done" || row.status === "closed"
      ? row.status
      : "open";
  const priority =
    row.priority === "high" ||
    row.priority === "medium" ||
    row.priority === "low"
      ? row.priority
      : "medium";
  const category = (TASK_CATEGORIES as readonly string[]).includes(row.category)
    ? (row.category as TaskCategory)
    : "content";
  return {
    id: row.id,
    title: row.title,
    why: row.why,
    action: row.action,
    priority,
    category,
    status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    sampleId: row.sampleId,
    ...(row.gitlab ? { gitlab: row.gitlab } : {}),
    ...(row.closedFromGitlab ? { closedFromGitlab: true } : {}),
  };
}

function normalizeBoardMeta(value: unknown): OverallRecommendationBoardMeta {
  if (typeof value !== "object" || value === null) {
    return emptyBoardMeta();
  }
  const record = value as Record<string, unknown>;
  const summary = typeof record.summary === "string" ? record.summary : "";
  const plan =
    typeof record.plan === "string" && record.plan.trim()
      ? record.plan
      : summary;
  const sourcesPreview = Array.isArray(record.sourcesPreview)
    ? record.sourcesPreview
        .map(readSource)
        .filter((row): row is OpportunitySource => row !== null)
    : [];
  return {
    summary,
    plan,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : "",
    lastSampleId:
      typeof record.lastSampleId === "string" ? record.lastSampleId : "",
    sourcesPreview,
  };
}

function emptyBoardMeta(): OverallRecommendationBoardMeta {
  return {
    summary: "",
    plan: "",
    updatedAt: "",
    lastSampleId: "",
    sourcesPreview: [],
  };
}

function readSource(value: unknown): OpportunitySource | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.host !== "string" ||
    typeof row.competitorMentions !== "number" ||
    typeof row.brandMentions !== "number" ||
    typeof row.brandDomainHits !== "number" ||
    typeof row.exampleTitle !== "string" ||
    typeof row.exampleUrl !== "string"
  ) {
    return null;
  }
  const competitors = Array.isArray(row.competitors)
    ? row.competitors.filter((name): name is string => typeof name === "string")
    : [];
  const origins = Array.isArray(row.origins)
    ? row.origins.filter(
        (origin): origin is "run" | "search" =>
          origin === "run" || origin === "search",
      )
    : (["run"] as const);
  return {
    host: row.host,
    competitorMentions: row.competitorMentions,
    competitors,
    brandMentions: row.brandMentions,
    brandDomainHits: row.brandDomainHits,
    exampleTitle: row.exampleTitle,
    exampleUrl: row.exampleUrl,
    origins: origins.length > 0 ? [...origins] : ["run"],
    contactEmail:
      typeof row.contactEmail === "string" ? row.contactEmail : null,
    contactFormUrl:
      typeof row.contactFormUrl === "string" ? row.contactFormUrl : null,
    contacts: readOpportunityContacts(row.contacts),
  };
}

function readOpportunityContacts(
  value: unknown,
): OpportunitySource["contacts"] {
  if (!Array.isArray(value)) return [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const contact = item as Record<string, unknown>;
    if (
      typeof contact.name !== "string" ||
      typeof contact.role !== "string" ||
      typeof contact.profileUrl !== "string"
    ) {
      continue;
    }
    const source: OpportunitySource["contacts"][number]["source"] =
      contact.source === "site" ||
      contact.source === "linkedin" ||
      contact.source === "search"
        ? contact.source
        : "search";
    return [
      {
        name: contact.name,
        role: contact.role,
        profileUrl: contact.profileUrl,
        source,
      },
    ];
  }
  return [];
}
