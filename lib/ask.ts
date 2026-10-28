import { connection } from "next/server";
import { type CallUsage, estimateCostUsd, roundUsd } from "@/lib/cost";
import type { Prompt } from "@/lib/prompt-fields";
import { type Citation, type Engine, engineLabel } from "@/lib/run-fields";

const OPENAI_MODEL = "gpt-5.5";
const PERPLEXITY_MODEL = "perplexity/sonar";
const REQUEST_TIMEOUT_MS = 120_000;

export type EngineAnswer = {
  answer: string;
  citations: Citation[];
  searched: boolean;
  model: string;
  costUsd: number | null;
};

export async function askEngine(
  engine: Engine,
  prompt: Prompt,
): Promise<EngineAnswer> {
  await connection();
  const key = apiKey(engine);
  if (engine === "chatgpt") return askOpenAI(prompt, key);
  return askPerplexity(prompt, key);
}

function apiKey(engine: Engine): string {
  const name = engine === "chatgpt" ? "OPENAI_KEY" : "PERPLEXITYAI_KEY";
  const key = process.env[name];
  if (!key) throw new Error(`${name} is not set.`);
  return key;
}

async function askOpenAI(prompt: Prompt, key: string): Promise<EngineAnswer> {
  const record = await postJson(
    "chatgpt",
    "https://api.openai.com/v1/responses",
    key,
    {
      model: OPENAI_MODEL,
      input: prompt.text,
      tools: [
        {
          type: "web_search",
          user_location: {
            type: "approximate",
            country: prompt.country,
          },
        },
      ],
    },
  );
  return readAnswer(record, "chatgpt", OPENAI_MODEL);
}

async function askPerplexity(
  prompt: Prompt,
  key: string,
): Promise<EngineAnswer> {
  const record = await postJson(
    "perplexity",
    "https://api.perplexity.ai/v1/agent",
    key,
    {
      model: PERPLEXITY_MODEL,
      input: prompt.text,
      language_preference: prompt.language,
      tools: [
        {
          type: "web_search",
          user_location: { country: prompt.country },
        },
      ],
    },
  );
  return readAnswer(record, "perplexity", PERPLEXITY_MODEL);
}

async function postJson(
  engine: Engine,
  url: string,
  key: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  const label = engineLabel(engine);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new Error(`${label} timed out.`);
    }
    throw new Error(`${label} could not be reached.`);
  }

  const raw = await response.text();
  if (!response.ok) throw new Error(apiError(label, response.status, raw));

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${label} returned a non-JSON response.`);
  }
  const record = asRecord(parsed);
  if (!record) throw new Error(`${label} returned an unexpected response.`);
  return record;
}

function readAnswer(
  record: Record<string, unknown>,
  engine: Engine,
  fallbackModel: string,
): EngineAnswer {
  const label = engineLabel(engine);
  const status = record.status;
  if (typeof status === "string" && status !== "completed") {
    throw new Error(statusMessage(label, record, status));
  }

  const items = outputItems(record);
  const fromMessages = answerText(items);
  const answer =
    fromMessages ||
    (typeof record.output_text === "string" ? record.output_text.trim() : "");
  if (!answer) throw new Error(`${label} returned no answer.`);

  const model =
    typeof record.model === "string" && record.model
      ? record.model
      : fallbackModel;

  return {
    answer,
    citations:
      engine === "chatgpt" ? urlCitations(items) : searchCitations(items),
    searched: items.some(
      (item) =>
        item.type === "web_search_call" || item.type === "search_results",
    ),
    model,
    costUsd: readCost(engine, record, items),
  };
}

function readCost(
  engine: Engine,
  record: Record<string, unknown>,
  items: Record<string, unknown>[],
): number | null {
  const usage = asRecord(record.usage);
  if (!usage) return null;
  const reported = asRecord(usage.cost);
  const total = reported?.total_cost;
  if (typeof total === "number" && Number.isFinite(total) && total >= 0) {
    return roundUsd(total);
  }
  const details = asRecord(usage.input_tokens_details);
  const call: CallUsage = {
    inputTokens: nonNegative(usage.input_tokens),
    cachedTokens: nonNegative(details?.cached_tokens),
    outputTokens: nonNegative(usage.output_tokens),
    searchCalls: countSearches(items),
  };
  return estimateCostUsd(engine, call);
}

function countSearches(items: Record<string, unknown>[]): number {
  let calls = 0;
  let sawResults = false;
  for (const item of items) {
    if (item.type === "search_results") sawResults = true;
    if (item.type !== "web_search_call") continue;
    const action = asRecord(item.action);
    if (!action || action.type === "search") calls += 1;
  }
  if (calls === 0 && sawResults) return 1;
  return calls;
}

function nonNegative(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

function outputItems(
  record: Record<string, unknown>,
): Record<string, unknown>[] {
  if (!Array.isArray(record.output)) return [];
  return record.output.flatMap((item) => {
    const row = asRecord(item);
    return row ? [row] : [];
  });
}

function answerText(items: Record<string, unknown>[]): string {
  const parts: string[] = [];
  for (const item of items) {
    if (item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const block of item.content) {
      const content = asRecord(block);
      if (content?.type === "output_text" && typeof content.text === "string") {
        parts.push(content.text);
      }
    }
  }
  return parts.join("\n").trim();
}

function urlCitations(items: Record<string, unknown>[]): Citation[] {
  const citations: Citation[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const block of item.content) {
      const content = asRecord(block);
      if (!content || !Array.isArray(content.annotations)) continue;
      for (const annotation of content.annotations) {
        const entry = asRecord(annotation);
        if (entry?.type !== "url_citation") continue;
        addCitation(citations, seen, entry.url, entry.title);
      }
    }
  }
  return citations;
}

function searchCitations(items: Record<string, unknown>[]): Citation[] {
  const citations: Citation[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item.type !== "search_results" || !Array.isArray(item.results))
      continue;
    for (const result of item.results) {
      const entry = asRecord(result);
      if (!entry) continue;
      addCitation(citations, seen, entry.url, entry.title);
    }
  }
  return citations;
}

function addCitation(
  citations: Citation[],
  seen: Set<string>,
  url: unknown,
  title: unknown,
): void {
  if (typeof url !== "string") return;
  if (!url.startsWith("https://") && !url.startsWith("http://")) return;
  if (seen.has(url)) return;
  seen.add(url);
  citations.push({
    url,
    title: typeof title === "string" && title.trim() ? title.trim() : url,
  });
}

function statusMessage(
  label: string,
  record: Record<string, unknown>,
  status: string,
): string {
  const error = asRecord(record.error);
  if (typeof error?.message === "string" && error.message) {
    return `${label}: ${error.message}`.slice(0, 400);
  }
  return `${label} returned status ${status}.`;
}

function apiError(label: string, status: number, raw: string): string {
  try {
    const record = asRecord(JSON.parse(raw));
    const error = record?.error;
    if (typeof error === "string" && error) {
      return `${label}: ${error}`.slice(0, 400);
    }
    const details = asRecord(error);
    if (typeof details?.message === "string" && details.message) {
      return `${label}: ${details.message}`.slice(0, 400);
    }
  } catch {
    return `${label} returned ${status}.`;
  }
  return `${label} returned ${status}.`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}
