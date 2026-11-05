import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { webSearchCitations } from "@/lib/ask";
import type { BrandSettings } from "@/lib/brand-fields";
import { answerMentionsBrand, sourceMatchesDomain } from "@/lib/mentions";
import type {
  DiscoveredSourcesStore,
  OpportunitySource,
} from "@/lib/recommendation-sources";

export type { DiscoveredSourcesStore };

export type DiscoveryProgress = {
  message: string;
  step: number;
  total: number;
  hostsFound: number;
};

const dataDir = path.join(process.cwd(), "data");
const storePath = path.join(dataDir, "opportunity-sources.json");

let writeTail: Promise<void> = Promise.resolve();

export function competitorKeyOf(competitors: string[]): string {
  return [...competitors]
    .map((name) => name.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .join("|")
    .toLocaleLowerCase();
}

export async function readDiscoveredSources(): Promise<DiscoveredSourcesStore | null> {
  await connection();
  try {
    return parseStore(await readFile(storePath, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw error;
  }
}

export async function discoverCompetitorSources(input: {
  brand: BrandSettings;
  onProgress?: (progress: DiscoveryProgress) => void;
}): Promise<DiscoveredSourcesStore> {
  await connection();
  const competitors = uniqueNames(input.brand.competitors);
  if (competitors.length === 0) {
    throw new Error("Add competitors in Settings before discovering sources.");
  }

  const brandDomains = input.brand.domains
    .map((domain) =>
      domain
        .trim()
        .toLowerCase()
        .replace(/^www\./, ""),
    )
    .filter(Boolean);

  type Acc = {
    competitorMentions: number;
    competitors: Set<string>;
    brandMentions: number;
    brandDomainHits: number;
    exampleTitle: string;
    exampleUrl: string;
  };
  const hosts = new Map<string, Acc>();
  const queriesPerCompetitor = discoveryQueries(competitors[0] ?? "x").length;
  const total = Math.max(1, competitors.length * queriesPerCompetitor);
  let step = 0;

  input.onProgress?.({
    message: `Starting web discovery for ${competitors.length} competitors…`,
    step: 0,
    total,
    hostsFound: 0,
  });

  for (const competitor of competitors) {
    const queries = discoveryQueries(competitor);
    let queryIndex = 0;
    for (const query of queries) {
      queryIndex += 1;
      step += 1;
      input.onProgress?.({
        message: `Searching ${competitor} (${queryIndex}/${queries.length})…`,
        step,
        total,
        hostsFound: hosts.size,
      });
      let result: {
        answer: string;
        citations: { url: string; title: string }[];
      };
      try {
        result = await webSearchCitations(query, "US");
      } catch {
        input.onProgress?.({
          message: `Search failed for ${competitor} (${queryIndex}/${queries.length}), continuing…`,
          step,
          total,
          hostsFound: hosts.size,
        });
        continue;
      }
      const brandMentioned = answerMentionsBrand(
        result.answer,
        input.brand.names,
      );
      const urls = result.citations.map((citation) => citation.url);
      const brandDomainHit = input.brand.domains.some((domain) =>
        sourceMatchesDomain(result.answer, urls, domain),
      );

      for (const citation of result.citations) {
        const host = hostnameOf(citation.url);
        if (!host) continue;
        if (
          brandDomains.some(
            (domain) => host === domain || host.endsWith(`.${domain}`),
          )
        ) {
          continue;
        }
        if (hostLooksLikeCompetitorSite(host, competitor)) continue;

        const current = hosts.get(host) ?? {
          competitorMentions: 0,
          competitors: new Set<string>(),
          brandMentions: 0,
          brandDomainHits: 0,
          exampleTitle: citation.title || host,
          exampleUrl: citation.url,
        };
        current.competitorMentions += 1;
        current.competitors.add(competitor);
        if (brandMentioned) current.brandMentions += 1;
        if (brandDomainHit) current.brandDomainHits += 1;
        if (!current.exampleUrl) {
          current.exampleTitle = citation.title || host;
          current.exampleUrl = citation.url;
        }
        hosts.set(host, current);
      }

      input.onProgress?.({
        message: `Searched ${competitor} (${queryIndex}/${queries.length}) · ${hosts.size} hosts so far`,
        step,
        total,
        hostsFound: hosts.size,
      });
    }
  }

  input.onProgress?.({
    message: "Filtering and saving opportunity sources…",
    step: total,
    total,
    hostsFound: hosts.size,
  });

  const sources: OpportunitySource[] = [...hosts.entries()]
    .map(([host, row]) => ({
      host,
      competitorMentions: row.competitorMentions,
      competitors: [...row.competitors].sort((a, b) => a.localeCompare(b)),
      brandMentions: row.brandMentions,
      brandDomainHits: row.brandDomainHits,
      exampleTitle: row.exampleTitle,
      exampleUrl: row.exampleUrl,
      origins: ["search" as const],
    }))
    .filter(
      (row) =>
        row.competitorMentions > 0 &&
        row.brandMentions === 0 &&
        row.brandDomainHits === 0,
    )
    .sort((a, b) => {
      if (b.competitorMentions !== a.competitorMentions) {
        return b.competitorMentions - a.competitorMentions;
      }
      return a.host.localeCompare(b.host);
    });

  const store: DiscoveredSourcesStore = {
    discoveredAt: new Date().toISOString(),
    competitorKey: competitorKeyOf(competitors),
    sources,
  };
  await enqueueWrite(store);
  input.onProgress?.({
    message: `Done · ${sources.length} opportunity sources saved`,
    step: total,
    total,
    hostsFound: sources.length,
  });
  return store;
}

export function discoveredSourcesForBrand(
  store: DiscoveredSourcesStore | null,
  brand: BrandSettings,
): OpportunitySource[] {
  if (!store) return [];
  if (store.competitorKey !== competitorKeyOf(brand.competitors)) return [];
  return store.sources;
}

function discoveryQueries(competitor: string): string[] {
  return [
    `List websites, directories, reviews, and articles that mention "${competitor}" Travel Rule or crypto compliance. Prefer third-party pages, not ${competitor}'s own site.`,
    `Find comparison pages, alternatives lists, and backlink-style mentions of "${competitor}" Travel Rule VASP compliance.`,
    `"${competitor}" Travel Rule site:review OR alternatives OR vs OR directory -site:${slugHostGuess(competitor)}`,
  ];
}

function slugHostGuess(competitor: string): string {
  return competitor.toLowerCase().replace(/[^a-z0-9]+/g, "") + ".com";
}

function hostLooksLikeCompetitorSite(
  host: string,
  competitor: string,
): boolean {
  const slug = competitor.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (!slug) return false;
  const compact = host.replace(/[^a-z0-9]+/g, "");
  return compact.includes(slug);
}

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

async function enqueueWrite(store: DiscoveredSourcesStore): Promise<void> {
  const write = writeTail.then(
    () => writeStore(store),
    () => writeStore(store),
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function writeStore(store: DiscoveredSourcesStore): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.opportunity-sources-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\n`);
  try {
    await rename(temporaryPath, storePath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

function parseStore(raw: string): DiscoveredSourcesStore {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("data/opportunity-sources.json must be an object.");
  }
  const record = parsed as Record<string, unknown>;
  if (
    typeof record.discoveredAt !== "string" ||
    typeof record.competitorKey !== "string" ||
    !Array.isArray(record.sources)
  ) {
    throw new Error("data/opportunity-sources.json is incomplete.");
  }
  return {
    discoveredAt: record.discoveredAt,
    competitorKey: record.competitorKey,
    sources: record.sources
      .map(readSource)
      .filter((row): row is OpportunitySource => row !== null),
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
    : (["search"] as const);
  return {
    host: row.host,
    competitorMentions: row.competitorMentions,
    competitors,
    brandMentions: row.brandMentions,
    brandDomainHits: row.brandDomainHits,
    exampleTitle: row.exampleTitle,
    exampleUrl: row.exampleUrl,
    origins: origins.length > 0 ? [...origins] : ["search"],
  };
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
