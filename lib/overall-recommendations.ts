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
}): Promise<OverallRecommendationBoard> {
  await connection();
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
  const siteAudits = await auditBrandSites().catch(() => [] as SiteAudit[]);

  let summary: string;
  let drafts: DraftTask[];
  try {
    const generated = await askPlan({
      brand: input.brand,
      prompts: input.prompts.filter((prompt) => prompt.active),
      snapshot,
      sourcesPreview,
      avoidTitles: avoid,
      siteAudits,
    });
    summary = generated.summary;
    drafts = generated.tasks;
  } catch {
    const fallback = fallbackPlan(snapshot, sourcesPreview, avoid, siteAudits);
    summary = fallback.summary;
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
}): Promise<OverallRecommendationBoard> {
  await connection();
  let next: OverallRecommendationBoard | null = null;
  await enqueueWrite((store) => {
    const index = store.tasks.findIndex((task) => task.id === input.id);
    if (index < 0) throw new Error("That task was not found.");
    const now = new Date().toISOString();
    const tasks = store.tasks.map((task, i) =>
      i === index ? { ...task, status: input.status, updatedAt: now } : task,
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

async function askPlan(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  snapshot: RecommendationSnapshot;
  sourcesPreview: OpportunitySource[];
  avoidTitles: string[];
  siteAudits: SiteAudit[];
}): Promise<{ summary: string; tasks: DraftTask[] }> {
  const key = process.env.OPENAI_KEY;
  if (!key) throw new Error("OPENAI_KEY is not set.");

  const instruction = [
    "You are an AEO (answer engine optimization) strategist.",
    "Using the evidence below, write a short overall plan to raise brand visibility in ChatGPT, Perplexity, and Gemini.",
    "Prefer proven AEO methods: earn presence on citation sources competitors already use, fix prompts with zero/low brand mention, publish comparison/alternative pages, strengthen first-party pages that match prompt language, pursue listings/reviews those answers cite.",
    "Also audit the first-party website pages provided (21analytics.co and docs.21analytics.ch).",
    "For each important gap on those sites, write a concrete task naming the exact URL to improve for AI visibility (clear definitions, FAQs, comparisons, structured facts, Travel Rule answers matching weak prompts).",
    "Include at least 2–4 tasks grounded in the site audit when pages were available.",
    "Tasks must be concrete and actionable — name a specific URL, prompt, or content action. No generic SEO advice.",
    "Do NOT repeat or rephrase any task in the avoid list — those are already open, done, or closed.",
    "Return JSON only with this shape:",
    '{"summary":"2-3 sentences","tasks":[{"title":"...","why":"...","action":"...","priority":"high|medium|low","category":"web|docs|content|listings|prompts"}]}',
    "Return 6 to 10 new tasks. priority must be high, medium, or low.",
    "category must be one of: web (third-party sites/citations), docs (docs.21analytics.ch), content (21analytics.co pages), listings (directories/reviews), prompts (prompt-specific visibility).",
    `Avoid suggesting these existing tasks:\n- ${input.avoidTitles.slice(0, 40).join("\n- ") || "(none)"}`,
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
  const text = extractOutputText(parsed);
  return parsePlanJson(text);
}

function parsePlanJson(text: string): { summary: string; tasks: DraftTask[] } {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1]?.trim() ?? trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Plan JSON missing.");
  const parsed: unknown = JSON.parse(body.slice(start, end + 1));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Plan JSON invalid.");
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.summary !== "string" || !record.summary.trim()) {
    throw new Error("Plan summary missing.");
  }
  if (!Array.isArray(record.tasks)) throw new Error("Plan tasks missing.");
  const tasks = record.tasks
    .map(readDraftTask)
    .filter((task): task is DraftTask => task !== null)
    .slice(0, 10);
  if (tasks.length === 0) throw new Error("Plan had no valid tasks.");
  return { summary: record.summary.trim(), tasks };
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
  if (text.includes("docs.21analytics") || text.includes("/docs"))
    return "docs";
  if (text.includes("21analytics.co")) return "content";
  if (
    text.includes("directory") ||
    text.includes("listing") ||
    text.includes("review site")
  ) {
    return "listings";
  }
  if (text.includes("prompt") || text.includes("coverage for"))
    return "prompts";
  return "web";
}

function fallbackPlan(
  snapshot: RecommendationSnapshot,
  sources: OpportunitySource[],
  avoidTitles: string[],
  siteAudits: SiteAudit[],
): { summary: string; tasks: DraftTask[] } {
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
        action: `Add clear Travel Rule definitions, FAQs, and structured product facts on ${page.url} that map to weak visibility prompts.`,
        priority: "high",
        category: page.url.includes("docs.") ? "docs" : "content",
      });
    }
    if (audit.root.includes("docs.21analytics.ch") && audit.pages[0]) {
      const docsHome = audit.pages[0];
      drafts.push({
        title: `Add AI-readable Travel Rule FAQ on ${docsHome.url}`,
        why: "Docs are a primary citation source for compliance questions.",
        action: `Create or expand an FAQ on ${docsHome.url} answering jurisdiction, VASP, and Travel Rule solution prompts in concise extractable blocks.`,
        priority: "high",
        category: "docs",
      });
    }
    if (audit.root.includes("21analytics.co")) {
      const marketing = audit.pages[0];
      if (marketing) {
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
  drafts.push({
    title: "Strengthen first-party pages for Travel Rule queries",
    why: `Overall visibility is ${visibility}; first-party pages that match prompt language are easier for engines to quote.`,
    action:
      "Update https://21analytics.co and https://docs.21analytics.ch with concise definitions, eligibility, and jurisdiction facts that map to your active prompts.",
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
  return {
    summary: `Overall brand visibility is ${visibility} across ${snapshot.okCount} answers in this sample. Focus on closing citation gaps where competitors already appear and lifting the weakest prompts.`,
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
  return {
    summary: typeof record.summary === "string" ? record.summary : "",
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
  };
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
