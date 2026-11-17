import { CHATGPT_MODEL } from "@/lib/models";
import {
  isQuotaOrBillingMessage,
  isRetryableRateLimit,
} from "@/lib/rate-limit";

const MAX_ANSWER_CHARS = 12_000;
const MAX_RESULT_NAMES = 20;

export function normalizeAnswer(answer: unknown): string | null {
  if (typeof answer !== "string") return null;
  const text = answer.trim();
  if (!text) return null;
  return text.length > MAX_ANSWER_CHARS
    ? text.slice(0, MAX_ANSWER_CHARS)
    : text;
}

export function knownNamesKey(names: readonly string[]): string {
  return [
    ...new Set(
      names
        .map((name) => name.trim().toLocaleLowerCase())
        .filter((name) => name.length > 0),
    ),
  ]
    .sort()
    .join("|");
}

export async function extractPotentialCompetitors(input: {
  answer: string;
  knownNames: string[];
}): Promise<string[]> {
  const key = process.env.OPENAI_KEY;
  if (!key) throw new Error("OPENAI_KEY is not set.");

  const knownList =
    input.knownNames.length > 0 ? input.knownNames.join(", ") : "(none)";
  const instruction = [
    "Extract other product or company names from the answer that are treated as alternatives or competitors.",
    "Exclude every name in the known list (case-insensitive).",
    "Do not invent names that are not in the answer.",
    "Do not include URLs, generic phrases, categories, or feature names.",
    "Return JSON only matching the schema.",
    `Known names to exclude: ${knownList}`,
    "Answer:",
    input.answer,
  ].join("\n\n");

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
      text: {
        format: {
          type: "json_schema",
          name: "potential_competitors",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["names"],
            properties: {
              names: {
                type: "array",
                items: { type: "string" },
              },
            },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  const raw = await response.text();
  if (!response.ok) {
    const message = extractApiError(response.status, raw);
    if (
      !isRetryableRateLimit(response.status, message) &&
      (response.status === 402 ||
        response.status === 429 ||
        isQuotaOrBillingMessage(message))
    ) {
      throw new PotentialCompetitorsPaymentError(message);
    }
    throw new Error(message);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Potential competitor extract returned invalid JSON.");
  }

  const names = readNames(parsed);
  return sanitizeNames(names, input.knownNames);
}

function readNames(payload: unknown): string[] {
  const fromOutput = parseJsonObject(extractOutputText(payload));
  if (fromOutput) {
    const names = fromOutput.names;
    if (
      Array.isArray(names) &&
      names.every((item) => typeof item === "string")
    ) {
      return names;
    }
  }

  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    const outputText =
      typeof record.output_text === "string" ? record.output_text : "";
    const fromTop = parseJsonObject(outputText);
    if (fromTop && Array.isArray(fromTop.names)) {
      return fromTop.names.filter(
        (item): item is string => typeof item === "string",
      );
    }
  }

  throw new Error("Potential competitor extract returned no names.");
}

function sanitizeNames(
  names: string[],
  knownNames: readonly string[],
): string[] {
  const known = new Set(
    knownNames.map((name) => name.trim().toLocaleLowerCase()).filter(Boolean),
  );
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key) || known.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_RESULT_NAMES) break;
  }
  return out;
}

function extractOutputText(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string" && record.output_text.trim()) {
    return record.output_text.trim();
  }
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

function parseJsonObject(text: string): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

/** OpenAI quota/billing — callers should hide the UI, not show an error. */
export class PotentialCompetitorsPaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PotentialCompetitorsPaymentError";
  }
}

export function isPotentialCompetitorsPaymentError(
  error: unknown,
): error is PotentialCompetitorsPaymentError {
  return error instanceof PotentialCompetitorsPaymentError;
}

function extractApiError(status: number, raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const error = record.error;
      if (typeof error === "string" && error.trim()) {
        return `Potential competitor extract failed: ${error}`.slice(0, 400);
      }
      if (typeof error === "object" && error !== null) {
        const details = error as Record<string, unknown>;
        if (typeof details.message === "string" && details.message.trim()) {
          return `Potential competitor extract failed: ${details.message}`.slice(
            0,
            400,
          );
        }
      }
    }
  } catch {
    // fall through
  }
  return `Potential competitor extract failed (${status}).`;
}
