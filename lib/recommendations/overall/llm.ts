import { type BrandSettings, competitorNames } from "@/lib/brand/brand-fields";
import { CHATGPT_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import type {
  RecommendationTask,
  TaskCategory,
  TaskPriority,
} from "@/lib/recommendations/overall/fields";
import { TASK_CATEGORIES } from "@/lib/recommendations/overall/fields";
import {
  isMaterialCompetitorGap,
  isMaterialVisibilityGap,
  MATERIAL_ENGINE_GAP_PP,
  type OpportunitySource,
  type RecommendationSnapshot,
  type WeakestEngine,
} from "@/lib/recommendations/sources/recommendation-sources";
import { ENGINES, engineLabel } from "@/lib/runs/run-fields";
import { formatSiteAuditsForPrompt, type SiteAudit } from "@/lib/site-audit";
import { formatShare } from "@/lib/visibility/visibility";

export type DraftTask = {
  title: string;
  why: string;
  action: string;
  priority: TaskPriority;
  category: TaskCategory;
};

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

export async function askStrategy(input: {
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

export async function askTasksFromStrategy(input: {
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
    "When the site audit lists AI agents under missing Allow, create concrete web tasks to add User-agent + Allow rules in robots.txt for those agents (e.g. Allow: /). Never recommend asking a host/CDN for crawl access.",
    "When the site audit lists missing priority schemas (Organization, WebSite, FAQPage), create concrete web tasks to add JSON-LD of those types on first-party pages.",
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

export async function askStrategyRevision(input: {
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

export function materialEngineFocus(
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

export function normalizeTitle(title: string): string {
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
