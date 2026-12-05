import { eq } from "drizzle-orm";
import {
  type BrandSettings,
  brandAliases,
  competitorNames,
} from "@/lib/brand/brand-fields";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { isDemoOrg } from "@/lib/demo/demo";
import { CHATGPT_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

export type SuggestedPrompt = {
  day: string;
  text: string;
  /** Company + product names fingerprint so caches do not leak across brands. */
  brandKey?: string;
  /** True after the suggestion was added as a prompt for this day. */
  used?: boolean;
};

export function hasSuggestionContext(brand: BrandSettings): boolean {
  return brandAliases(brand).length > 0;
}

export async function readTodaysSuggestion(input: {
  brand: BrandSettings;
  prompts: Prompt[];
}): Promise<SuggestedPrompt | null> {
  if (!hasSuggestionContext(input.brand)) return null;

  const day = utcDay();
  const brandKey = brandKeyOf(input.brand);

  const cached = await withWorkspace(async ({ workspace }) => {
    const stored = parseSuggested(workspace.suggestedPrompt);
    if (
      stored?.day === day &&
      stored.brandKey === brandKey &&
      stored.text.trim()
    ) {
      return stored;
    }
    return null;
  });
  if (cached) {
    if (cached.used || suggestionAlreadyAdded(cached.text, input.prompts)) {
      if (!cached.used) await markSuggestionUsed(cached);
      // Return used so the UI can show the collapsed “added” state.
      return { ...cached, used: true };
    }
    return cached;
  }

  // Demo account: never call OpenAI; only the seeded cache (above) is shown.
  const demo = await withWorkspace(async ({ workspace }) =>
    isDemoOrg(workspace.clerkOrgId),
  );
  if (demo) return null;

  // Keep the OpenAI call outside the DB transaction.
  const text = await generateSuggestion(input).catch(() => null);
  if (!text?.trim()) return null;
  if (suggestionAlreadyAdded(text, input.prompts)) {
    return { day, text: text.trim(), brandKey, used: true };
  }

  const next: SuggestedPrompt = { day, text: text.trim(), brandKey };
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await db
      .update(workspaces)
      .set({ suggestedPrompt: next })
      .where(eq(workspaces.clerkOrgId, workspace.clerkOrgId));
    return next;
  });
}

/** Hide today's suggestion after it was saved as a prompt (until the next UTC day). */
export async function markTodaysSuggestionUsedIfMatches(
  promptText: string,
): Promise<void> {
  const day = utcDay();
  await withWorkspace(async ({ workspace }) => {
    const stored = parseSuggested(workspace.suggestedPrompt);
    if (!stored || stored.day !== day || stored.used) return;
    if (!samePromptText(stored.text, promptText)) return;
    await persistUsed(workspace.clerkOrgId, stored);
  });
}

async function markSuggestionUsed(stored: SuggestedPrompt): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const current = parseSuggested(workspace.suggestedPrompt);
    if (
      !current ||
      current.day !== stored.day ||
      current.text !== stored.text ||
      current.used
    ) {
      return;
    }
    await persistUsed(workspace.clerkOrgId, current);
  });
}

async function persistUsed(
  clerkOrgId: string,
  stored: SuggestedPrompt,
): Promise<void> {
  const db = getDb();
  await db
    .update(workspaces)
    .set({ suggestedPrompt: { ...stored, used: true } })
    .where(eq(workspaces.clerkOrgId, clerkOrgId));
}

function suggestionAlreadyAdded(text: string, prompts: Prompt[]): boolean {
  return prompts.some((prompt) => samePromptText(prompt.text, text));
}

function samePromptText(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function brandKeyOf(brand: BrandSettings): string {
  return brandAliases(brand)
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join("|");
}

async function generateSuggestion(input: {
  brand: BrandSettings;
  prompts: Prompt[];
}): Promise<string> {
  const key = process.env.OPENAI_KEY;
  if (!key) {
    throw new Error("OPENAI_KEY is not set.");
  }

  const aliases = brandAliases(input.brand);
  const domains = input.brand.domains.filter(
    (domain) => domain.trim().length > 0,
  );
  const competitors = competitorNames(input.brand);
  const existing = input.prompts
    .map((prompt) => prompt.text.trim())
    .filter(Boolean)
    .slice(0, 20);

  const instruction = [
    "Write one short research prompt a person might ask ChatGPT, Perplexity, or Gemini.",
    "It should help measure AI visibility for the brand below in whatever category that brand operates in.",
    "Infer the industry only from the company name, product names, domains, and competitors provided.",
    "Do not assume Travel Rule, crypto, finance, or any other vertical unless those terms appear in the brand context.",
    "Sound natural, not promotional. Do not name the brand unless useful as a comparison.",
    "Return only the prompt text, no quotes or explanation.",
    `Company name: ${input.brand.companyName.trim() || "(none)"}`,
    `Product names: ${input.brand.productNames.filter((n) => n.trim()).join(", ") || "(none)"}`,
    `Search aliases: ${aliases.join(", ")}`,
    `Brand domains: ${domains.join(", ") || "(none)"}`,
    `Competitors: ${competitors.join(", ") || "(none)"}`,
    existing.length > 0
      ? `Avoid repeating these existing prompts:\n- ${existing.join("\n- ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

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
    signal: AbortSignal.timeout(60_000),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Suggestion request failed (${response.status}).`);
  }
  const parsed: unknown = JSON.parse(raw);
  const text = extractOutputText(parsed).replace(/^["'\s]+|["'\s]+$/g, "");
  if (!text) throw new Error("Suggestion was empty.");
  return text.slice(0, 500);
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

function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function parseSuggested(value: unknown): SuggestedPrompt | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.day !== "string" || typeof record.text !== "string") {
    return null;
  }
  return {
    day: record.day,
    text: record.text,
    brandKey:
      typeof record.brandKey === "string" && record.brandKey.length > 0
        ? record.brandKey
        : undefined,
    used: record.used === true,
  };
}
