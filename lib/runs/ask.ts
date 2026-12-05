import { connection } from "next/server";
import { type CallUsage, estimateCostUsd, roundUsd } from "@/lib/cost";
import { CHATGPT_MODEL, GEMINI_MODEL, PERPLEXITY_MODEL } from "@/lib/models";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  isRetryableRateLimit,
  parseRetryAfterMs,
  RateLimitError,
} from "@/lib/rate-limit";
import {
  type Citation,
  type CostSource,
  type Engine,
  engineLabel,
} from "@/lib/runs/run-fields";

const REQUEST_TIMEOUT_MS = 120_000;

export type RunCost = {
  costUsd: number | null;
  costSource: CostSource | null;
};

export type EngineAnswer = {
  answer: string;
  citations: Citation[];
  searched: boolean;
  model: string;
  costUsd: number | null;
  costSource: CostSource | null;
};

export async function askEngine(
  engine: Engine,
  prompt: Prompt,
): Promise<EngineAnswer> {
  await connection();
  const key = apiKey(engine);
  if (engine === "chatgpt") return askOpenAI(prompt, key);
  if (engine === "perplexity") return askPerplexity(prompt, key);
  return askGemini(prompt, key);
}

/** OpenAI web search used for competitor source discovery (citations only). */
export async function webSearchCitations(
  query: string,
  country = "US",
): Promise<{ answer: string; citations: Citation[] }> {
  await connection();
  const key = apiKey("chatgpt");
  const prompt: Prompt = {
    id: "web-search",
    text: query,
    country,
    language: "en",
    active: true,
  };
  const result = await askOpenAI(prompt, key);
  return { answer: result.answer, citations: result.citations };
}

function apiKey(engine: Engine): string {
  const name =
    engine === "chatgpt"
      ? "OPENAI_KEY"
      : engine === "perplexity"
        ? "PERPLEXITYAI_KEY"
        : "GEMINIAPI_KEY";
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
      model: CHATGPT_MODEL,
      input: prompt.text,
      store: false,
      reasoning: { effort: "none" },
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
  return readAnswer(record, "chatgpt", CHATGPT_MODEL);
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

const COUNTRY_POINT: Record<string, { latitude: number; longitude: number }> = {
  US: { latitude: 38.91, longitude: -77.04 },
  CH: { latitude: 46.95, longitude: 7.45 },
  DE: { latitude: 52.52, longitude: 13.4 },
  LI: { latitude: 47.14, longitude: 9.52 },
  FR: { latitude: 48.86, longitude: 2.35 },
  GB: { latitude: 51.51, longitude: -0.13 },
  SE: { latitude: 59.33, longitude: 18.07 },
  IT: { latitude: 41.9, longitude: 12.5 },
};

async function askGemini(prompt: Prompt, key: string): Promise<EngineAnswer> {
  const retrieval: Record<string, unknown> = {
    language_code: prompt.language,
  };
  const point = COUNTRY_POINT[prompt.country];
  if (point) retrieval.lat_lng = point;
  const record = await postJson(
    "gemini",
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    key,
    {
      contents: [{ role: "user", parts: [{ text: prompt.text }] }],
      tools: [{ google_search: {} }],
      tool_config: { retrieval_config: retrieval },
    },
    "goog",
  );
  return readGemini(record);
}

async function postJson(
  engine: Engine,
  url: string,
  key: string,
  body: unknown,
  auth: "bearer" | "goog" = "bearer",
): Promise<Record<string, unknown>> {
  const label = engineLabel(engine);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (auth === "goog") headers["x-goog-api-key"] = key;
  else headers.Authorization = `Bearer ${key}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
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
  if (!response.ok) {
    const message = apiError(label, response.status, raw);
    // Quota/billing (often HTTP 429) must not become RateLimitError — callers
    // persist a failed run and keep sibling engines / autorun moving.
    if (isRetryableRateLimit(response.status, message)) {
      throw new RateLimitError(
        message,
        parseRetryAfterMs(response.headers.get("retry-after")),
      );
    }
    throw new Error(message);
  }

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

  const cost = readCost(engine, record, items);
  return {
    answer,
    citations:
      engine === "chatgpt" ? urlCitations(items) : searchCitations(items),
    searched: items.some(
      (item) =>
        item.type === "web_search_call" || item.type === "search_results",
    ),
    model,
    costUsd: cost.costUsd,
    costSource: cost.costSource,
  };
}

function readGemini(record: Record<string, unknown>): EngineAnswer {
  const candidate = asRecord(
    Array.isArray(record.candidates) ? record.candidates[0] : null,
  );
  const content = asRecord(candidate?.content);
  const answer = Array.isArray(content?.parts)
    ? content.parts
        .map((part) => {
          const row = asRecord(part);
          return typeof row?.text === "string" ? row.text : "";
        })
        .join("\n")
        .trim()
    : "";
  if (!answer) throw new Error("Gemini returned no answer.");

  const grounding = asRecord(candidate?.groundingMetadata);
  const queries = Array.isArray(grounding?.webSearchQueries)
    ? grounding.webSearchQueries.flatMap((query) =>
        typeof query === "string" && query.trim() ? [query.trim()] : [],
      )
    : [];
  const citations = groundingCitations(grounding);
  const usage = asRecord(record.usageMetadata);
  const model =
    typeof record.modelVersion === "string" && record.modelVersion
      ? record.modelVersion
      : GEMINI_MODEL;

  const cost: RunCost = usage
    ? {
        costUsd: estimateCostUsd("gemini", {
          inputTokens: nonNegative(usage.promptTokenCount),
          cachedTokens: nonNegative(usage.cachedContentTokenCount),
          outputTokens:
            nonNegative(usage.candidatesTokenCount) +
            nonNegative(usage.thoughtsTokenCount),
          searchCalls: new Set(queries).size,
        }),
        costSource: "estimated",
      }
    : { costUsd: null, costSource: null };

  return {
    answer,
    citations,
    searched: queries.length > 0 || citations.length > 0,
    model,
    costUsd: cost.costUsd,
    costSource: cost.costSource,
  };
}

function groundingCitations(
  grounding: Record<string, unknown> | null,
): Citation[] {
  if (!grounding || !Array.isArray(grounding.groundingChunks)) return [];
  const citations: Citation[] = [];
  const seen = new Set<string>();
  for (const chunk of grounding.groundingChunks) {
    const web = asRecord(asRecord(chunk)?.web);
    if (!web) continue;
    addCitation(citations, seen, web.uri, web.title);
  }
  return citations;
}

function readCost(
  engine: Engine,
  record: Record<string, unknown>,
  items: Record<string, unknown>[],
): RunCost {
  const usage = asRecord(record.usage);
  if (!usage) return { costUsd: null, costSource: null };
  const reported = asRecord(usage.cost);
  const total = reported?.total_cost;
  if (typeof total === "number" && Number.isFinite(total) && total >= 0) {
    return { costUsd: roundUsd(total), costSource: "billed" };
  }
  const details = asRecord(usage.input_tokens_details);
  const call: CallUsage = {
    inputTokens: nonNegative(usage.input_tokens),
    cachedTokens: nonNegative(details?.cached_tokens),
    outputTokens: nonNegative(usage.output_tokens),
    searchCalls: countSearches(items),
  };
  return {
    costUsd: estimateCostUsd(engine, call),
    costSource: "estimated",
  };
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
