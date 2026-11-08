import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import type { BrandSettings } from "@/lib/brand-fields";
import { formatShare } from "@/lib/visibility";
import { CHATGPT_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompt-fields";
import {
  discoveredSourcesForBrand,
  readDiscoveredSources,
} from "@/lib/competitor-source-discovery";
import { closeGitlabIssue } from "@/lib/gitlab";
import type {
  OverallRecommendationBoard,
  RecommendationTask,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "@/lib/overall-recommendation-fields";
import { TASK_CATEGORIES } from "@/lib/overall-recommendation-fields";
import {
  buildRecommendationSnapshot,
  combinedOpportunitySources,
  type OpportunitySource,
  type RecommendationSnapshot,
} from "@/lib/recommendation-sources";
import type { Run } from "@/lib/run-fields";
import { ENGINES, engineLabel } from "@/lib/run-fields";
import {
  auditBrandSites,
  formatSiteAuditsForPrompt,
  type SiteAudit,
} from "@/lib/site-audit";

export type {
  OverallRecommendationBoard,
  OverallRecommendationPlan,
  RecommendationTask,
  TaskCategory,
  TaskGitlabLink,
  TaskPriority,
  TaskStatus,
} from "@/lib/overall-recommendation-fields";

type DraftTask = {
  title: string;
  why: string;
  action: string;
  priority: TaskPriority;
  category: TaskCategory;
};

const dataDir = path.join(process.cwd(), "data");
const storePath = path.join(dataDir, "overall-recommendations.json");

let writeTail: Promise<void> = Promise.resolve();

export async function readOverallBoard(): Promise<OverallRecommendationBoard | null> {
  await connection();
  const board = await readStore();
  if (board.tasks.length === 0 && !board.summary.trim()) return null;
  return board;
}

/** @deprecated use readOverallBoard */
export async function readOverallPlan(
  _sampleId?: string,
): Promise<OverallRecommendationBoard | null> {
  return readOverallBoard();
}

export async function generateOverallPlan(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  runs: Run[];
  sampleId?: string;
  mode?: "expand" | "strategy";
}): Promise<OverallRecommendationBoard> {
  await connection();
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

    let board: OverallRecommendationBoard = emptyBoard();
    await enqueueWrite((store) => {
      const now = new Date().toISOString();
      board = {
        ...store,
        summary,
        plan,
        updatedAt: now,
        lastSampleId: snapshot.sampleId,
        sourcesPreview,
      };
      return board;
    });
    return board;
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

  let board: OverallRecommendationBoard = emptyBoard();
  await enqueueWrite((store) => {
    const now = new Date().toISOString();
    const known = new Set(
      store.tasks.map((task) => normalizeTitle(task.title)),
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
    board = {
      summary,
      plan,
      updatedAt: now,
      lastSampleId: snapshot.sampleId,
      sourcesPreview,
      tasks: [...store.tasks, ...additions],
    };
    return board;
  });
  return board;
}

export async function updateOverallTaskStatus(input: {
  id: string;
  status: TaskStatus;
  source?: "local" | "gitlab";
}): Promise<OverallRecommendationBoard> {
  await connection();
  const source = input.source ?? "local";
  let linkedGitlab: RecommendationTask["gitlab"] | undefined;
  let next: OverallRecommendationBoard | null = null;
  await enqueueWrite((store) => {
    const index = store.tasks.findIndex((task) => task.id === input.id);
    if (index < 0) throw new Error("That task was not found.");
    linkedGitlab = store.tasks[index]?.gitlab;
    const now = new Date().toISOString();
    const closedFromGitlab =
      input.status === "open"
        ? false
        : source === "gitlab" &&
          (input.status === "done" || input.status === "closed");
    const tasks = store.tasks.map((task, i) => {
      if (i !== index) return task;
      const { closedFromGitlab: _prev, ...rest } = task;
      return {
        ...rest,
        status: input.status,
        updatedAt: now,
        ...(closedFromGitlab ? { closedFromGitlab: true } : {}),
      };
    });
    next = {
      ...store,
      updatedAt: now,
      tasks,
    };
    return next;
  });
  if (!next) throw new Error("Could not update the task.");

  if (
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

  return next;
}

export async function updateOverallTaskContent(input: {
  id: string;
  title: string;
  why: string;
  action: string;
}): Promise<OverallRecommendationBoard> {
  await connection();
  const title = input.title.trim();
  const why = input.why.trim();
  const action = input.action.trim();
  if (!title || !why || !action) {
    throw new Error("Title, why, and action are required.");
  }

  let next: OverallRecommendationBoard | null = null;
  await enqueueWrite((store) => {
    const index = store.tasks.findIndex((task) => task.id === input.id);
    if (index < 0) throw new Error("That task was not found.");
    const now = new Date().toISOString();
    const tasks = store.tasks.map((task, i) =>
      i === index ? { ...task, title, why, action, updatedAt: now } : task,
    );
    next = {
      ...store,
      updatedAt: now,
      tasks,
    };
    return next;
  });
  if (!next) throw new Error("Could not update the task.");
  return next;
}

export async function linkOverallTaskGitlab(input: {
  id: string;
  gitlab: {
    projectId: number;
    issueIid: number;
    webUrl: string;
  };
}): Promise<OverallRecommendationBoard> {
  await connection();
  let next: OverallRecommendationBoard | null = null;
  await enqueueWrite((store) => {
    const index = store.tasks.findIndex((task) => task.id === input.id);
    if (index < 0) throw new Error("That task was not found.");
    const now = new Date().toISOString();
    const tasks = store.tasks.map((task, i) =>
      i === index
        ? {
            ...task,
            gitlab: {
              projectId: input.gitlab.projectId,
              issueIid: input.gitlab.issueIid,
              webUrl: input.gitlab.webUrl,
            },
            updatedAt: now,
          }
        : task,
    );
    next = {
      ...store,
      updatedAt: now,
      tasks,
    };
    return next;
  });
  if (!next) throw new Error("Could not link the GitLab issue.");
  return next;
}

export async function unlinkOverallTaskGitlab(input: {
  id: string;
}): Promise<OverallRecommendationBoard> {
  await connection();
  let next: OverallRecommendationBoard | null = null;
  await enqueueWrite((store) => {
    const index = store.tasks.findIndex((task) => task.id === input.id);
    if (index < 0) throw new Error("That task was not found.");
    const now = new Date().toISOString();
    const tasks = store.tasks.map((task, i) => {
      if (i !== index) return task;
      const { gitlab: _removed, ...rest } = task;
      return { ...rest, updatedAt: now };
    });
    next = {
      ...store,
      updatedAt: now,
      tasks,
    };
    return next;
  });
  if (!next) throw new Error("Could not unlink the GitLab issue.");
  return next;
}

export async function reviseOverallStrategy(input: {
  prompt: string;
}): Promise<OverallRecommendationBoard> {
  await connection();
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

  let next: OverallRecommendationBoard | null = null;
  await enqueueWrite((store) => {
    const now = new Date().toISOString();
    next = {
      ...store,
      summary,
      plan,
      updatedAt: now,
    };
    return next;
  });
  if (!next) throw new Error("Could not revise the strategy.");
  return next;
}

const STRATEGY_SHAPE =
  '{"summary":"1-2 sentences","plan":"exactly 2 short paragraphs as plain text with \\n\\n between them"}';

const STRATEGY_RULES = [
  "Strategy is a tight plan of priorities and causal WHY — not a restatement of task titles.",
  "Exactly 2 paragraphs. No fluff, no throat-clearing, no success-criteria padding.",
  "Paragraph 1: diagnosis from the evidence (visibility, weak prompts, citation gaps).",
  "Paragraph 2: ordered priorities and WHY that sequence (cite hosts, prompts, or site pages).",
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
  const instruction = [
    "You are an AEO (answer engine optimization) operator.",
    "The Strategy below is already decided. Derive concrete tasks that implement it.",
    "Do NOT rewrite the strategy. Do NOT invent a parallel plan. Every task must clearly implement a priority already justified in the strategy.",
    "Each task why must state the causal reason from the strategy/evidence (not a paraphrase of the title).",
    "Tasks must be concrete — name a specific URL, host, prompt, or content action. No generic SEO advice.",
    "action may use light Markdown (links, bold, lists) when it helps readability.",
    "Include at least 2–4 tasks grounded in the site audit when pages were available.",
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
    `Brand names: ${input.brand.names.join(", ") || "unknown"}`,
    `Brand domains: ${input.brand.domains.join(", ") || "unknown"}`,
    `Competitors: ${input.brand.competitors.join(", ") || "unknown"}`,
    `Sample id: ${input.snapshot.sampleId}`,
    `Overall visibility: ${formatShare(input.snapshot.overall)} (${input.snapshot.overall.mentioned}/${input.snapshot.overall.total})`,
    `By engine: ${ENGINES.map((engine) => `${engineLabel(engine)} ${formatShare(input.snapshot.byEngine[engine])}`).join("; ")}`,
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
  const topHosts = sources.slice(0, 3).map((row) => row.host);
  const weak = snapshot.weakPrompts[0];
  const drafts: DraftTask[] = [];
  if (topHosts.length > 0) {
    drafts.push({
      title: `Pursue presence on ${topHosts[0]}`,
      why: "Competitors already appear in AI answers that cite this source, while your brand does not.",
      action: `Audit how competitors are represented on ${topHosts.join(", ")}, then pitch or publish content that earns equivalent citations.`,
      priority: "high",
      category: "web",
    });
  }
  if (weak) {
    drafts.push({
      title: `Improve coverage for “${weak.text.slice(0, 80)}${weak.text.length > 80 ? "…" : ""}”`,
      why: `Brand mention rate on this prompt is ${weak.share}.`,
      action:
        "Publish a clear, quotable answer page aligned to this prompt’s wording and ensure competitor comparison facts are easy to extract.",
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
  const summary = `Visibility ${visibility} across ${snapshot.okCount} answers — close citation gaps and lift weak prompts.`;
  const competitorLeaders = snapshot.entityShares
    .slice(1, 4)
    .map((row) => row.name)
    .join(", ");
  const plan = [
    `Visibility is ${visibility} across ${snapshot.okCount} answers${
      weak
        ? `; weakest coverage is “${weak.text.slice(0, 90)}${weak.text.length > 90 ? "…" : ""}” (${weak.share})`
        : ""
    }. Competitors win citations more often than the brand, so the bet is closing gaps engines already use — not broad SEO.`,
    [
      topHosts.length > 0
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
  try {
    return parseStore(await readFile(storePath, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) {
      return emptyBoard();
    }
    throw error;
  }
}

async function enqueueWrite(
  change: (
    store: OverallRecommendationBoard,
  ) =>
    | OverallRecommendationBoard
    | void
    | Promise<OverallRecommendationBoard | void>,
): Promise<void> {
  const write = writeTail.then(
    async () => {
      const store = await readStore();
      const result = await change(store);
      await writeStore(result ?? store);
    },
    async () => {
      const store = await readStore();
      const result = await change(store);
      await writeStore(result ?? store);
    },
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function writeStore(store: OverallRecommendationBoard): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.overall-recommendations-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\n`);
  try {
    await rename(temporaryPath, storePath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

function emptyBoard(): OverallRecommendationBoard {
  return {
    summary: "",
    plan: "",
    updatedAt: "",
    lastSampleId: "",
    sourcesPreview: [],
    tasks: [],
  };
}

function parseStore(raw: string): OverallRecommendationBoard {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("data/overall-recommendations.json must be an object.");
  }
  const record = parsed as Record<string, unknown>;

  // Migrate legacy { bySampleId: { [id]: plan } } into one durable board.
  if (
    typeof record.bySampleId === "object" &&
    record.bySampleId !== null &&
    !Array.isArray(record.tasks)
  ) {
    return migrateLegacy(record.bySampleId as Record<string, unknown>);
  }

  const tasks = Array.isArray(record.tasks)
    ? record.tasks
        .map(readStoredTask)
        .filter((task): task is RecommendationTask => task !== null)
    : [];
  const sourcesPreview = Array.isArray(record.sourcesPreview)
    ? record.sourcesPreview
        .map(readSource)
        .filter((row): row is OpportunitySource => row !== null)
    : [];
  const summary = typeof record.summary === "string" ? record.summary : "";
  const plan =
    typeof record.plan === "string" && record.plan.trim()
      ? record.plan
      : summary;
  return {
    summary,
    plan,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : "",
    lastSampleId:
      typeof record.lastSampleId === "string" ? record.lastSampleId : "",
    sourcesPreview,
    tasks,
  };
}

function migrateLegacy(
  bySampleId: Record<string, unknown>,
): OverallRecommendationBoard {
  const tasks: RecommendationTask[] = [];
  let summary = "";
  let updatedAt = "";
  let lastSampleId = "";
  let sourcesPreview: OpportunitySource[] = [];
  const seen = new Set<string>();

  const entries = Object.entries(bySampleId).sort((left, right) => {
    const leftAt = planGeneratedAt(left[1]);
    const rightAt = planGeneratedAt(right[1]);
    return leftAt.localeCompare(rightAt);
  });

  for (const [sampleId, value] of entries) {
    if (typeof value !== "object" || value === null) continue;
    const plan = value as Record<string, unknown>;
    if (typeof plan.summary === "string") summary = plan.summary;
    if (typeof plan.generatedAt === "string") updatedAt = plan.generatedAt;
    lastSampleId = sampleId;
    if (Array.isArray(plan.sourcesPreview)) {
      sourcesPreview = plan.sourcesPreview
        .map(readSource)
        .filter((row): row is OpportunitySource => row !== null);
    }
    if (!Array.isArray(plan.tasks)) continue;
    const createdAt =
      typeof plan.generatedAt === "string"
        ? plan.generatedAt
        : new Date().toISOString();
    for (const item of plan.tasks) {
      const draft = readDraftTask(item);
      if (!draft) continue;
      const key = normalizeTitle(draft.title);
      if (seen.has(key)) continue;
      seen.add(key);
      tasks.push({
        id: randomUUID(),
        title: draft.title,
        why: draft.why,
        action: draft.action,
        priority: draft.priority,
        category: draft.category,
        status: "open",
        createdAt,
        updatedAt: createdAt,
        sampleId,
      });
    }
  }

  return {
    summary,
    plan: summary,
    updatedAt,
    lastSampleId,
    sourcesPreview,
    tasks,
  };
}

function planGeneratedAt(value: unknown): string {
  if (typeof value !== "object" || value === null) return "";
  const record = value as Record<string, unknown>;
  return typeof record.generatedAt === "string" ? record.generatedAt : "";
}

function readStoredTask(value: unknown): RecommendationTask | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const draft = readDraftTask(value);
  if (!draft) return null;
  const status =
    row.status === "open" || row.status === "done" || row.status === "closed"
      ? row.status
      : "open";
  const createdAt =
    typeof row.createdAt === "string"
      ? row.createdAt
      : new Date().toISOString();
  const updatedAt =
    typeof row.updatedAt === "string" ? row.updatedAt : createdAt;
  const gitlab = readStoredGitlabLink(row.gitlab);
  return {
    id: typeof row.id === "string" && row.id ? row.id : randomUUID(),
    title: draft.title,
    why: draft.why,
    action: draft.action,
    priority: draft.priority,
    category: draft.category,
    status,
    createdAt,
    updatedAt,
    sampleId: typeof row.sampleId === "string" ? row.sampleId : "",
    ...(gitlab ? { gitlab } : {}),
    ...(row.closedFromGitlab === true ? { closedFromGitlab: true } : {}),
  };
}

function readStoredGitlabLink(
  value: unknown,
): RecommendationTask["gitlab"] | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const row = value as Record<string, unknown>;
  if (
    typeof row.projectId !== "number" ||
    !Number.isInteger(row.projectId) ||
    typeof row.issueIid !== "number" ||
    !Number.isInteger(row.issueIid) ||
    typeof row.webUrl !== "string" ||
    !row.webUrl.trim()
  ) {
    return undefined;
  }
  return {
    projectId: row.projectId,
    issueIid: row.issueIid,
    webUrl: row.webUrl.trim(),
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

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
