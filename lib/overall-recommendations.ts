import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import type { BrandSettings } from "@/lib/brand-fields";
import { formatShare } from "@/lib/visibility";
import { CHATGPT_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompt-fields";
import {
  buildRecommendationSnapshot,
  type OpportunitySource,
  type RecommendationSnapshot,
} from "@/lib/recommendation-sources";
import type { Run } from "@/lib/run-fields";
import { ENGINES, engineLabel } from "@/lib/run-fields";

export type RecommendationTask = {
  title: string;
  why: string;
  action: string;
  priority: "high" | "medium" | "low";
};

export type OverallRecommendationPlan = {
  sampleId: string;
  generatedAt: string;
  summary: string;
  tasks: RecommendationTask[];
  sourcesPreview: OpportunitySource[];
};

type Store = {
  bySampleId: Record<string, OverallRecommendationPlan>;
};

const dataDir = path.join(process.cwd(), "data");
const storePath = path.join(dataDir, "overall-recommendations.json");

let writeTail: Promise<void> = Promise.resolve();

export async function readOverallPlan(
  sampleId: string,
): Promise<OverallRecommendationPlan | null> {
  await connection();
  const store = await readStore();
  return store.bySampleId[sampleId] ?? null;
}

export async function generateOverallPlan(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  runs: Run[];
  sampleId?: string;
}): Promise<OverallRecommendationPlan> {
  await connection();
  const snapshot = buildRecommendationSnapshot(input);
  if (!snapshot) {
    throw new Error("Run visibility first so there is a sample to analyze.");
  }

  const sourcesPreview = snapshot.opportunitySources.slice(0, 12);
  let summary: string;
  let tasks: RecommendationTask[];
  try {
    const generated = await askPlan({
      brand: input.brand,
      prompts: input.prompts.filter((prompt) => prompt.active),
      snapshot,
      sourcesPreview,
    });
    summary = generated.summary;
    tasks = generated.tasks;
  } catch {
    const fallback = fallbackPlan(snapshot, sourcesPreview);
    summary = fallback.summary;
    tasks = fallback.tasks;
  }

  const plan: OverallRecommendationPlan = {
    sampleId: snapshot.sampleId,
    generatedAt: new Date().toISOString(),
    summary,
    tasks: tasks.slice(0, 8),
    sourcesPreview,
  };
  await enqueueWrite(async (store) => {
    store.bySampleId[plan.sampleId] = plan;
  });
  return plan;
}

async function askPlan(input: {
  brand: BrandSettings;
  prompts: Prompt[];
  snapshot: RecommendationSnapshot;
  sourcesPreview: OpportunitySource[];
}): Promise<{ summary: string; tasks: RecommendationTask[] }> {
  const key = process.env.OPENAI_KEY;
  if (!key) throw new Error("OPENAI_KEY is not set.");

  const instruction = [
    "You are an AEO (answer engine optimization) strategist.",
    "Using the evidence below, write a short overall plan to raise brand visibility in ChatGPT, Perplexity, and Gemini.",
    "Prefer proven AEO methods: earn presence on citation sources competitors already use, fix prompts with zero/low brand mention, publish comparison/alternative pages, strengthen first-party pages that match prompt language, pursue listings/reviews those answers cite.",
    "Tasks must be concrete and actionable — name a specific site, prompt, or content action. No generic SEO advice.",
    "Return JSON only with this shape:",
    '{"summary":"2-3 sentences","tasks":[{"title":"...","why":"...","action":"...","priority":"high|medium|low"}]}',
    "Return 6 to 8 tasks. priority must be high, medium, or low.",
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

function parsePlanJson(text: string): {
  summary: string;
  tasks: RecommendationTask[];
} {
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
    .map(readTask)
    .filter((task): task is RecommendationTask => task !== null)
    .slice(0, 8);
  if (tasks.length === 0) throw new Error("Plan had no valid tasks.");
  return { summary: record.summary.trim(), tasks };
}

function readTask(value: unknown): RecommendationTask | null {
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
  return { title, why, action, priority };
}

function fallbackPlan(
  snapshot: RecommendationSnapshot,
  sources: OpportunitySource[],
): { summary: string; tasks: RecommendationTask[] } {
  const visibility = formatShare(snapshot.overall);
  const topHosts = sources.slice(0, 3).map((row) => row.host);
  const weak = snapshot.weakPrompts[0];
  const tasks: RecommendationTask[] = [];
  if (topHosts.length > 0) {
    tasks.push({
      title: `Pursue presence on ${topHosts[0]}`,
      why: "Competitors already appear in AI answers that cite this source, while your brand does not.",
      action: `Audit how competitors are represented on ${topHosts.join(", ")}, then pitch or publish content that earns equivalent citations.`,
      priority: "high",
    });
  }
  if (weak) {
    tasks.push({
      title: `Improve coverage for “${weak.text.slice(0, 80)}${weak.text.length > 80 ? "…" : ""}”`,
      why: `Brand mention rate on this prompt is ${weak.share}.`,
      action:
        "Publish a clear, quotable answer page aligned to this prompt’s wording and ensure competitor comparison facts are easy to extract.",
      priority: "high",
    });
  }
  tasks.push({
    title: "Publish a comparison page against top competitors",
    why: "Answer engines often cite comparison and alternatives content when ranking vendors.",
    action: `Create an honest comparison covering ${
      snapshot.entityShares
        .slice(1, 4)
        .map((row) => row.name)
        .join(", ") || "key competitors"
    } with structured facts and citations.`,
    priority: "medium",
  });
  tasks.push({
    title: "Strengthen first-party pages for Travel Rule queries",
    why: `Overall visibility is ${visibility}; first-party pages that match prompt language are easier for engines to quote.`,
    action:
      "Update product and docs pages with concise definitions, eligibility, and jurisdiction facts that map to your active prompts.",
    priority: "medium",
  });
  while (tasks.length < 6) {
    tasks.push({
      title: "Expand authoritative listings and reviews",
      why: "Independent listings show up as citations when models recommend vendors.",
      action:
        "Identify directories and review sites already cited in your sample answers and submit accurate brand profiles.",
      priority: "low",
    });
  }
  return {
    summary: `Overall brand visibility is ${visibility} across ${snapshot.okCount} answers in this sample. Focus on closing citation gaps where competitors already appear and lifting the weakest prompts.`,
    tasks: tasks.slice(0, 8),
  };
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

async function readStore(): Promise<Store> {
  try {
    return parseStore(await readFile(storePath, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) return { bySampleId: {} };
    throw error;
  }
}

async function enqueueWrite(
  change: (store: Store) => void | Promise<void>,
): Promise<void> {
  const write = writeTail.then(
    async () => {
      const store = await readStore();
      await change(store);
      await writeStore(store);
    },
    async () => {
      const store = await readStore();
      await change(store);
      await writeStore(store);
    },
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function writeStore(store: Store): Promise<void> {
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

function parseStore(raw: string): Store {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("data/overall-recommendations.json must be an object.");
  }
  const record = parsed as Record<string, unknown>;
  const bySampleId =
    typeof record.bySampleId === "object" && record.bySampleId !== null
      ? (record.bySampleId as Record<string, unknown>)
      : {};
  const next: Store = { bySampleId: {} };
  for (const [sampleId, value] of Object.entries(bySampleId)) {
    const plan = parsePlan(value, sampleId);
    if (plan) next.bySampleId[sampleId] = plan;
  }
  return next;
}

function parsePlan(
  value: unknown,
  fallbackSampleId: string,
): OverallRecommendationPlan | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.summary !== "string" ||
    typeof record.generatedAt !== "string" ||
    !Array.isArray(record.tasks)
  ) {
    return null;
  }
  const tasks = record.tasks
    .map(readTask)
    .filter((task): task is RecommendationTask => task !== null);
  const sourcesPreview = Array.isArray(record.sourcesPreview)
    ? record.sourcesPreview
        .map(readSource)
        .filter((row): row is OpportunitySource => row !== null)
    : [];
  return {
    sampleId:
      typeof record.sampleId === "string" ? record.sampleId : fallbackSampleId,
    generatedAt: record.generatedAt,
    summary: record.summary,
    tasks,
    sourcesPreview,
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
  return {
    host: row.host,
    competitorMentions: row.competitorMentions,
    competitors,
    brandMentions: row.brandMentions,
    brandDomainHits: row.brandDomainHits,
    exampleTitle: row.exampleTitle,
    exampleUrl: row.exampleUrl,
  };
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
