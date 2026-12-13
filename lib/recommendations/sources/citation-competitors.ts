import type { LandscapeEntity } from "@/lib/brand/competitors";
import { answerMentionsAlias } from "@/lib/mentions";

export type CitationRef = {
  url: string;
  title: string;
};

const FETCH_TIMEOUT_MS = 4_000;
const MAX_HTML_CHARS = 200_000;
const DEFAULT_MAX_FETCHES = 15;
const DEFAULT_CONCURRENCY = 4;
const MIN_PATH_SLUG_LENGTH = 3;

export type CitationFetchBudget = {
  remaining: number;
  cache: Map<string, string | null>;
  inFlight: Map<string, Promise<string | null>>;
  active: number;
  concurrency: number;
  waiters: Array<() => void>;
};

export function createCitationFetchBudget(
  maxFetches = DEFAULT_MAX_FETCHES,
  concurrency = DEFAULT_CONCURRENCY,
): CitationFetchBudget {
  return {
    remaining: maxFetches,
    cache: new Map(),
    inFlight: new Map(),
    active: 0,
    concurrency,
    waiters: [],
  };
}

/** Title, path, and optional page-text matches. No single-cite fallback. */
export function matchCompetitorsOnCitation(input: {
  citation: CitationRef;
  candidates: LandscapeEntity[];
  pageText?: string | null;
}): string[] {
  const matched = new Set<string>();
  for (const entity of input.candidates) {
    if (
      entity.aliases.some((alias) =>
        answerMentionsAlias(input.citation.title, alias),
      )
    ) {
      matched.add(entity.label);
      continue;
    }
    if (
      entity.aliases.some((alias) =>
        pathMentionsAlias(input.citation.url, alias),
      )
    ) {
      matched.add(entity.label);
      continue;
    }
    if (
      input.pageText &&
      entity.aliases.some((alias) =>
        answerMentionsAlias(input.pageText as string, alias),
      )
    ) {
      matched.add(entity.label);
    }
  }
  return [...matched].sort((left, right) => left.localeCompare(right));
}

/**
 * Attribute competitors for one citation.
 * Title → path → single-cite fallback → optional pageText.
 */
export function competitorsForCitation(input: {
  citation: CitationRef;
  candidates: LandscapeEntity[];
  citationCountInAnswer: number;
  pageText?: string | null;
}): string[] {
  const matched = matchCompetitorsOnCitation({
    citation: input.citation,
    candidates: input.candidates,
    pageText: input.pageText,
  });
  if (matched.length > 0) return matched;
  if (
    input.citationCountInAnswer === 1 &&
    input.candidates.length === 1 &&
    input.candidates[0]
  ) {
    return [input.candidates[0].label];
  }
  return [];
}

export async function competitorsForCitationWithFetch(input: {
  citation: CitationRef;
  candidates: LandscapeEntity[];
  citationCountInAnswer: number;
  budget: CitationFetchBudget;
  fetchHtml?: (url: string) => Promise<string>;
}): Promise<string[]> {
  const withoutFetch = competitorsForCitation({
    citation: input.citation,
    candidates: input.candidates,
    citationCountInAnswer: input.citationCountInAnswer,
  });
  if (withoutFetch.length > 0) return withoutFetch;
  if (input.candidates.length === 0) return [];

  const pageText = await readCitationPageText({
    url: input.citation.url,
    budget: input.budget,
    fetchHtml: input.fetchHtml,
  });
  if (!pageText) return [];

  return matchCompetitorsOnCitation({
    citation: input.citation,
    candidates: input.candidates,
    pageText,
  });
}

export function preferDeeperExampleUrl(
  currentUrl: string,
  nextUrl: string,
): boolean {
  try {
    const current = new URL(currentUrl);
    const next = new URL(nextUrl);
    const currentDepth =
      current.pathname === "/" ? 0 : current.pathname.replace(/\/$/, "").length;
    const nextDepth =
      next.pathname === "/" ? 0 : next.pathname.replace(/\/$/, "").length;
    return nextDepth > currentDepth;
  } catch {
    return false;
  }
}

export function pathMentionsAlias(url: string, alias: string): boolean {
  const slug = alias.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (slug.length < MIN_PATH_SLUG_LENGTH) return false;
  try {
    const parsed = new URL(url);
    const compact = `${parsed.pathname}${parsed.search}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
    return compact.includes(slug);
  } catch {
    return false;
  }
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

async function readCitationPageText(input: {
  url: string;
  budget: CitationFetchBudget;
  fetchHtml?: (url: string) => Promise<string>;
}): Promise<string | null> {
  const cached = input.budget.cache.get(input.url);
  if (cached !== undefined) return cached;

  const pending = input.budget.inFlight.get(input.url);
  if (pending) return pending;

  if (input.budget.remaining <= 0) {
    input.budget.cache.set(input.url, null);
    return null;
  }
  input.budget.remaining -= 1;

  const task = (async () => {
    await acquireFetchSlot(input.budget);
    try {
      const html = input.fetchHtml
        ? await input.fetchHtml(input.url)
        : await defaultFetchHtml(input.url);
      const text = htmlToPlainText(html);
      const value = text || null;
      input.budget.cache.set(input.url, value);
      return value;
    } catch {
      input.budget.cache.set(input.url, null);
      return null;
    } finally {
      releaseFetchSlot(input.budget);
      input.budget.inFlight.delete(input.url);
    }
  })();

  input.budget.inFlight.set(input.url, task);
  return task;
}

async function defaultFetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "User-Agent": "zurpaz/1.0 (+citation-competitors)",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("text/html") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("xml") &&
    !contentType.includes("text/plain")
  ) {
    throw new Error(`unsupported content-type ${contentType || "unknown"}`);
  }
  const text = await response.text();
  return text.length > MAX_HTML_CHARS ? text.slice(0, MAX_HTML_CHARS) : text;
}

async function acquireFetchSlot(budget: CitationFetchBudget): Promise<void> {
  if (budget.active < budget.concurrency) {
    budget.active += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    budget.waiters.push(() => {
      budget.active += 1;
      resolve();
    });
  });
}

function releaseFetchSlot(budget: CitationFetchBudget): void {
  budget.active = Math.max(0, budget.active - 1);
  const next = budget.waiters.shift();
  if (next) next();
}
