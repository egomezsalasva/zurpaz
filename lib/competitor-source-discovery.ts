import { eq } from "drizzle-orm";
import { webSearchCitations } from "@/lib/ask";
import { brandAliases, type BrandSettings } from "@/lib/brand-fields";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { answerMentionsBrand, sourceMatchesDomain } from "@/lib/mentions";
import type { Prompt } from "@/lib/prompt-fields";
import {
  buildRecommendationSnapshot,
  emptyOpportunityContacts,
  type DiscoveredSourcesStore,
  type OpportunityContact,
  type OpportunitySource,
  type OpportunitySourceStatuses,
} from "@/lib/recommendation-sources";
import type { Run } from "@/lib/run-fields";
import { enrichSourceContacts } from "@/lib/source-contact-enrichment";
import { ensureWorkspace, withWorkspace } from "@/lib/workspace";

export type { DiscoveredSourcesStore };

export type DiscoveryProgress = {
  message: string;
  step: number;
  total: number;
  hostsFound: number;
};

const MIN_SHARE_OF_VOICE = 10;
const MAX_NEW_HOSTS_PER_RUN = 8;

export function competitorKeyOf(competitors: string[]): string {
  return [...competitors]
    .map((name) => name.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .join("|")
    .toLocaleLowerCase();
}

export async function readDiscoveredSources(): Promise<DiscoveredSourcesStore | null> {
  const { workspace } = await ensureWorkspace();
  return normalizeStore(workspace.opportunitySources);
}

export async function discoverCompetitorSources(input: {
  brand: BrandSettings;
  runs: Run[];
  prompts: Prompt[];
  onProgress?: (progress: DiscoveryProgress) => void;
}): Promise<DiscoveredSourcesStore> {
  const allCompetitors = uniqueNames(input.brand.competitors);
  if (allCompetitors.length === 0) {
    throw new Error("Add competitors in Settings before discovering sources.");
  }

  const competitorKey = competitorKeyOf(allCompetitors);
  const existingStore = await readDiscoveredSources();
  const existingSources =
    existingStore && existingStore.competitorKey === competitorKey
      ? existingStore.sources
      : [];
  const knownHosts = new Set(existingSources.map((source) => source.host));

  const qualifying = qualifyingCompetitors({
    brand: input.brand,
    runs: input.runs,
    prompts: input.prompts,
    competitors: allCompetitors,
  });
  const skipped = allCompetitors.filter(
    (name) =>
      !qualifying.some(
        (row) => row.toLocaleLowerCase() === name.toLocaleLowerCase(),
      ),
  );

  const existingStatuses = existingStore?.statuses ?? {};

  if (qualifying.length === 0) {
    const store: DiscoveredSourcesStore = {
      discoveredAt: new Date().toISOString(),
      competitorKey,
      sources: existingSources,
      statuses: existingStatuses,
    };
    await saveStore(store);
    input.onProgress?.({
      message: `No competitors at ≥${MIN_SHARE_OF_VOICE}% share of voice; kept ${existingSources.length} existing sources`,
      step: 1,
      total: 1,
      hostsFound: existingSources.length,
    });
    return store;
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
  const searchTotal = qualifying.length;
  const enrichBudget = MAX_NEW_HOSTS_PER_RUN;
  const total = searchTotal + enrichBudget + 1;
  let step = 0;

  input.onProgress?.({
    message:
      skipped.length > 0
        ? `Searching ${qualifying.length} competitors (≥${MIN_SHARE_OF_VOICE}% SoV); skipped ${skipped.join(", ")}`
        : `Searching ${qualifying.length} competitors (≥${MIN_SHARE_OF_VOICE}% SoV)…`,
    step: 0,
    total,
    hostsFound: knownHosts.size,
  });

  for (const competitor of qualifying) {
    step += 1;
    const query = discoveryQuery(competitor);
    input.onProgress?.({
      message: `Searching ${competitor}…`,
      step,
      total,
      hostsFound: knownHosts.size + hosts.size,
    });

    let result: {
      answer: string;
      citations: { url: string; title: string }[];
    };
    try {
      result = await webSearchCitations(query, "US");
    } catch {
      input.onProgress?.({
        message: `Search failed for ${competitor}, continuing…`,
        step,
        total,
        hostsFound: knownHosts.size + hosts.size,
      });
      continue;
    }

    const brandMentioned = answerMentionsBrand(
      result.answer,
      brandAliases(input.brand),
    );
    const urls = result.citations.map((citation) => citation.url);
    const brandDomainHit = input.brand.domains.some((domain) =>
      sourceMatchesDomain(result.answer, urls, domain),
    );

    for (const citation of result.citations) {
      const host = hostnameOf(citation.url);
      if (!host) continue;
      if (knownHosts.has(host)) continue;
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
      message: `Searched ${competitor} · ${hosts.size} new hosts so far`,
      step,
      total,
      hostsFound: knownHosts.size + hosts.size,
    });
  }

  const newCandidates: OpportunitySource[] = [...hosts.entries()]
    .map(([host, row]) => ({
      host,
      competitorMentions: row.competitorMentions,
      competitors: [...row.competitors].sort((a, b) => a.localeCompare(b)),
      brandMentions: row.brandMentions,
      brandDomainHits: row.brandDomainHits,
      exampleTitle: row.exampleTitle,
      exampleUrl: row.exampleUrl,
      origins: ["search" as const],
      ...emptyOpportunityContacts(),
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
    })
    .slice(0, MAX_NEW_HOSTS_PER_RUN);

  const enriched: OpportunitySource[] = [];
  for (const candidate of newCandidates) {
    step += 1;
    input.onProgress?.({
      message: `Finding contacts for ${candidate.host}…`,
      step,
      total,
      hostsFound: knownHosts.size + enriched.length,
    });
    try {
      const contacts = await enrichSourceContacts(candidate.host);
      enriched.push({
        ...candidate,
        contactEmail: contacts.contactEmail,
        contactFormUrl: contacts.contactFormUrl,
        contacts: contacts.contacts.slice(0, 1),
      });
    } catch {
      enriched.push(candidate);
    }
  }

  step = total;
  input.onProgress?.({
    message: "Merging and saving opportunity sources…",
    step,
    total,
    hostsFound: knownHosts.size + enriched.length,
  });

  const mergedByHost = new Map<string, OpportunitySource>();
  for (const source of existingSources) {
    mergedByHost.set(source.host, source);
  }
  for (const source of enriched) {
    mergedByHost.set(source.host, source);
  }

  const sources = [...mergedByHost.values()].sort((a, b) => {
    if (b.competitorMentions !== a.competitorMentions) {
      return b.competitorMentions - a.competitorMentions;
    }
    return a.host.localeCompare(b.host);
  });

  const store: DiscoveredSourcesStore = {
    discoveredAt: new Date().toISOString(),
    competitorKey,
    sources,
    statuses: existingStatuses,
  };
  await saveStore(store);
  input.onProgress?.({
    message: `Done · added ${enriched.length} new sources (${sources.length} total)`,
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

function qualifyingCompetitors(input: {
  brand: BrandSettings;
  runs: Run[];
  prompts: Prompt[];
  competitors: string[];
}): string[] {
  const snapshot = buildRecommendationSnapshot({
    runs: input.runs,
    brand: input.brand,
    prompts: input.prompts,
  });
  if (!snapshot) return [];

  const brandLabels = new Set(
    brandAliases(input.brand).map((name) => name.trim().toLocaleLowerCase()),
  );
  const shareByName = new Map<string, number>();
  for (const row of snapshot.entityShares) {
    const key = row.name.trim().toLocaleLowerCase();
    if (brandLabels.has(key)) continue;
    const rate = row.total === 0 ? 0 : (row.mentioned / row.total) * 100;
    shareByName.set(key, rate);
  }

  return input.competitors.filter((name) => {
    const rate = shareByName.get(name.trim().toLocaleLowerCase()) ?? 0;
    return rate >= MIN_SHARE_OF_VOICE;
  });
}

function discoveryQuery(competitor: string): string {
  return `List websites, directories, reviews, and articles that mention "${competitor}". Prefer third-party pages, not ${competitor}'s own site.`;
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

async function saveStore(store: DiscoveredSourcesStore): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await db
      .update(workspaces)
      .set({ opportunitySources: store })
      .where(eq(workspaces.id, workspace.id));
  });
}

function normalizeStore(value: unknown): DiscoveredSourcesStore | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.discoveredAt !== "string" ||
    !record.discoveredAt.trim() ||
    typeof record.competitorKey !== "string" ||
    !Array.isArray(record.sources)
  ) {
    return null;
  }
  return {
    discoveredAt: record.discoveredAt,
    competitorKey: record.competitorKey,
    sources: record.sources
      .map(readSource)
      .filter((row): row is OpportunitySource => row !== null),
    statuses: readStatuses(record.statuses),
  };
}

function readStatuses(value: unknown): OpportunitySourceStatuses {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  const result: OpportunitySourceStatuses = {};
  for (const [host, status] of Object.entries(value)) {
    if (status === "done" || status === "closed") {
      result[host.toLowerCase()] = status;
    }
  }
  return result;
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
    contactEmail:
      typeof row.contactEmail === "string" ? row.contactEmail : null,
    contactFormUrl:
      typeof row.contactFormUrl === "string" ? row.contactFormUrl : null,
    contacts: readContacts(row.contacts),
  };
}

function readContacts(value: unknown): OpportunityContact[] {
  if (!Array.isArray(value)) return [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    if (
      typeof row.name !== "string" ||
      typeof row.role !== "string" ||
      typeof row.profileUrl !== "string"
    ) {
      continue;
    }
    const source =
      row.source === "site" ||
      row.source === "linkedin" ||
      row.source === "search"
        ? row.source
        : "search";
    return [
      {
        name: row.name,
        role: row.role,
        profileUrl: row.profileUrl,
        source,
      },
    ];
  }
  return [];
}
