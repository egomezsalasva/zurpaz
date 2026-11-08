import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import type { BrandSettings } from "@/lib/brand-fields";
import { CHATGPT_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompt-fields";

export type SuggestedPrompt = {
  day: string;
  text: string;
  /** Brand names fingerprint so industry-specific caches do not leak across brands. */
  brandKey?: string;
};

const dataDir = path.join(process.cwd(), "data");
const suggestedPath = path.join(dataDir, "suggested-prompt.json");

let writeTail: Promise<void> = Promise.resolve();

export function hasSuggestionContext(brand: BrandSettings): boolean {
  return brand.names.some((name) => name.trim().length > 0);
}

export async function readTodaysSuggestion(input: {
  brand: BrandSettings;
  prompts: Prompt[];
}): Promise<SuggestedPrompt | null> {
  await connection();
  if (!hasSuggestionContext(input.brand)) return null;

  const day = utcDay();
  const brandKey = brandKeyOf(input.brand);
  const stored = await readStored();
  if (
    stored?.day === day &&
    stored.brandKey === brandKey &&
    stored.text.trim()
  ) {
    return stored;
  }

  const text = await generateSuggestion(input).catch(() => null);
  if (!text?.trim()) return null;

  const next: SuggestedPrompt = { day, text: text.trim(), brandKey };
  await queueWrite(next);
  return next;
}

function brandKeyOf(brand: BrandSettings): string {
  return brand.names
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

  const names = input.brand.names.filter((name) => name.trim().length > 0);
  const domains = input.brand.domains.filter(
    (domain) => domain.trim().length > 0,
  );
  const competitors = input.brand.competitors.filter(
    (name) => name.trim().length > 0,
  );
  const existing = input.prompts
    .map((prompt) => prompt.text.trim())
    .filter(Boolean)
    .slice(0, 20);

  const instruction = [
    "Write one short research prompt a person might ask ChatGPT, Perplexity, or Gemini.",
    "It should help measure AI visibility for the brand below in whatever category that brand operates in.",
    "Infer the industry only from the brand names, domains, and competitors provided.",
    "Do not assume Travel Rule, crypto, finance, or any other vertical unless those terms appear in the brand context.",
    "Sound natural, not promotional. Do not name the brand unless useful as a comparison.",
    "Return only the prompt text, no quotes or explanation.",
    `Brand names: ${names.join(", ")}`,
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

async function readStored(): Promise<SuggestedPrompt | null> {
  try {
    return parseSuggested(await readFile(suggestedPath, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw error;
  }
}

async function queueWrite(value: SuggestedPrompt): Promise<void> {
  const write = writeTail.then(
    () => writeSuggested(value),
    () => writeSuggested(value),
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function writeSuggested(value: SuggestedPrompt): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.suggested-prompt-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`);
  try {
    await rename(temporaryPath, suggestedPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

function parseSuggested(raw: string): SuggestedPrompt {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("data/suggested-prompt.json must be an object.");
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.day !== "string" || typeof record.text !== "string") {
    throw new Error("data/suggested-prompt.json is missing day or text.");
  }
  return {
    day: record.day,
    text: record.text,
    brandKey:
      typeof record.brandKey === "string" && record.brandKey.length > 0
        ? record.brandKey
        : undefined,
  };
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
