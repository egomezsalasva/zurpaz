import { type BrandSettings, brandAliases } from "@/lib/brand/brand-fields";
import {
  type LandscapeEntity,
  landscapeEntities,
} from "@/lib/brand/competitors";
import {
  answerMentionsAlias,
  answerMentionsBrand,
  sourceMatchesDomain,
} from "@/lib/mentions";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import {
  competitorsForCitation,
  competitorsForCitationWithFetch,
  createCitationFetchBudget,
  preferDeeperExampleUrl,
} from "@/lib/recommendations/sources/citation-competitors";
import { isCompetitorOwnedHost } from "@/lib/recommendations/sources/competitor-owned-host";
import { ENGINES, type Engine, type Run } from "@/lib/runs/run-fields";
import {
  type EngineShare,
  formatShare,
  type RunGroup,
  runGroupsOf,
  shareOf,
} from "@/lib/visibility/visibility";

export type CitationAttributionMode = "full" | "heuristic" | "none";

export type OpportunityOrigin = "run" | "search";

export type OpportunityContact = {
  name: string;
  role: string;
  profileUrl: string;
  source: "site" | "linkedin" | "search";
};

export type OpportunitySource = {
  host: string;
  competitorMentions: number;
  competitors: string[];
  brandMentions: number;
  brandDomainHits: number;
  exampleTitle: string;
  exampleUrl: string;
  origins: OpportunityOrigin[];
  contactEmail: string | null;
  contactFormUrl: string | null;
  contacts: OpportunityContact[];
};

export function emptyOpportunityContacts(): Pick<
  OpportunitySource,
  "contactEmail" | "contactFormUrl" | "contacts"
> {
  return {
    contactEmail: null,
    contactFormUrl: null,
    contacts: [],
  };
}

export type OpportunitySourceStatus = "done" | "closed";

export type OpportunitySourceStatuses = Record<string, OpportunitySourceStatus>;

export type DiscoveredSourcesStore = {
  discoveredAt: string;
  competitorKey: string;
  sources: OpportunitySource[];
  /** Host → done/closed; survives rediscovery rewrites. */
  statuses: OpportunitySourceStatuses;
};

export type WeakPrompt = {
  promptId: string;
  text: string;
  mentioned: number;
  total: number;
  share: string;
};

/** Percentage-point gap that counts as a material imbalance (competitor or visibility). */
export const MATERIAL_ENGINE_GAP_PP = 10;

export type WeakestEngine = {
  engine: Engine;
  share: string;
  mentioned: number;
  total: number;
  /** Brand mention rate pp behind the best engine with answers (visibility). */
  gapVsBestPp: number;
  bestEngine: Engine;
  bestShare: string;
  /**
   * Brand rate − best competitor rate on this engine, in percentage points.
   * Negative means behind that competitor.
   */
  competitorGapPp: number;
  bestCompetitor: string | null;
  bestCompetitorShare: string;
  weakPrompts: WeakPrompt[];
  opportunitySources: OpportunitySource[];
};

/** True when brand is materially behind the top competitor on this engine. */
export function isMaterialCompetitorGap(weakest: WeakestEngine): boolean {
  return weakest.competitorGapPp <= -MATERIAL_ENGINE_GAP_PP;
}

/** True when brand visibility lags the best engine by a material margin. */
export function isMaterialVisibilityGap(weakest: WeakestEngine): boolean {
  return weakest.gapVsBestPp >= MATERIAL_ENGINE_GAP_PP;
}

export type RecommendationSnapshot = {
  sampleId: string;
  startedAt: string;
  okCount: number;
  overall: EngineShare;
  byEngine: Record<Engine, EngineShare>;
  entityShares: {
    name: string;
    mentioned: number;
    total: number;
    share: string;
  }[];
  weakPrompts: WeakPrompt[];
  opportunitySources: OpportunitySource[];
  weakestEngine: WeakestEngine | null;
};

export function pickRecommendationSample(runs: Run[]): RunGroup | null {
  const groups = runGroupsOf(runs);
  if (groups.length === 0) return null;
  return (
    [...groups].sort((left, right) => {
      const leftOk = left.runs.filter((run) => run.status === "ok").length;
      const rightOk = right.runs.filter((run) => run.status === "ok").length;
      if (rightOk !== leftOk) return rightOk - leftOk;
      return right.startedAt.localeCompare(left.startedAt);
    })[0] ?? null
  );
}

export async function buildRecommendationSnapshot(input: {
  runs: Run[];
  brand: BrandSettings;
  prompts: Prompt[];
  sampleId?: string;
  /** full = title/path then fetch; heuristic = no network; none = skip sources. */
  citationAttribution?: CitationAttributionMode;
  fetchHtml?: (url: string) => Promise<string>;
}): Promise<RecommendationSnapshot | null> {
  const groups = runGroupsOf(input.runs);
  const group = input.sampleId
    ? (groups.find((item) => item.sampleId === input.sampleId) ?? null)
    : pickRecommendationSample(input.runs);
  if (!group) return null;

  const okRuns = group.runs.filter((run) => run.status === "ok");
  const active = input.prompts.filter((prompt) => prompt.active);
  const entities = landscapeEntities(
    brandAliases(input.brand),
    input.brand.competitors,
  );
  const brandEntity = entities[0] ?? null;
  const competitorEntities = entities.slice(1);
  const citationAttribution = input.citationAttribution ?? "full";

  const overall = shareOf(okRuns);
  const byEngine = Object.fromEntries(
    ENGINES.map((engine) => [engine, shareOf(okRuns, engine)]),
  ) as Record<Engine, EngineShare>;

  const entityShares = entities.map((entity) => {
    const mentioned = okRuns.filter((run) =>
      mentionsEntity(run.answer, entity),
    ).length;
    const share = { mentioned, total: okRuns.length };
    return {
      name: entity.label,
      mentioned,
      total: okRuns.length,
      share: formatShare(share),
    };
  });

  const weakPrompts = weakPromptsForSample(okRuns, active);
  const opportunitySources =
    citationAttribution === "none"
      ? []
      : await citationGaps({
          runs: okRuns,
          brand: input.brand,
          brandEntity,
          competitorEntities,
          citationAttribution,
          fetchHtml: input.fetchHtml,
        });
  const weakestEngine = await buildWeakestEngine({
    okRuns,
    byEngine,
    active,
    brand: input.brand,
    brandEntity,
    competitorEntities,
    citationAttribution,
    fetchHtml: input.fetchHtml,
  });

  return {
    sampleId: group.sampleId,
    startedAt: group.startedAt,
    okCount: okRuns.length,
    overall,
    byEngine,
    entityShares,
    weakPrompts,
    opportunitySources,
    weakestEngine,
  };
}

export async function buildWeakestEngine(input: {
  okRuns: Run[];
  byEngine: Record<Engine, EngineShare>;
  active: Prompt[];
  brand: BrandSettings;
  brandEntity: LandscapeEntity | null;
  competitorEntities: LandscapeEntity[];
  citationAttribution?: CitationAttributionMode;
  fetchHtml?: (url: string) => Promise<string>;
}): Promise<WeakestEngine | null> {
  const ranked = ENGINES.map((engine) => {
    const share = input.byEngine[engine];
    const engineRuns = input.okRuns.filter((run) => run.engine === engine);
    const competitive = competitiveGapForEngine({
      engineRuns,
      brandEntity: input.brandEntity,
      competitorEntities: input.competitorEntities,
    });
    return {
      engine,
      share,
      ...competitive,
    };
  }).filter((row) => row.share.total > 0);
  if (ranked.length === 0) return null;

  const rateOf = (share: EngineShare) =>
    share.total === 0 ? 0 : share.mentioned / share.total;

  // Primary: most behind top competitor; secondary: lowest brand visibility.
  const weakest = [...ranked].sort((left, right) => {
    if (left.competitorGapPp !== right.competitorGapPp) {
      return left.competitorGapPp - right.competitorGapPp;
    }
    const rateDiff = rateOf(left.share) - rateOf(right.share);
    if (rateDiff !== 0) return rateDiff;
    if (right.share.total !== left.share.total) {
      return right.share.total - left.share.total;
    }
    return ENGINES.indexOf(left.engine) - ENGINES.indexOf(right.engine);
  })[0];
  const bestVisibility = [...ranked].sort((left, right) => {
    const rateDiff = rateOf(right.share) - rateOf(left.share);
    if (rateDiff !== 0) return rateDiff;
    if (right.share.total !== left.share.total) {
      return right.share.total - left.share.total;
    }
    return ENGINES.indexOf(left.engine) - ENGINES.indexOf(right.engine);
  })[0];
  if (!weakest || !bestVisibility) return null;

  const gapVsBestPp =
    Math.round((rateOf(bestVisibility.share) - rateOf(weakest.share)) * 1000) /
    10;
  const engineRuns = input.okRuns.filter(
    (run) => run.engine === weakest.engine,
  );

  return {
    engine: weakest.engine,
    share: formatShare(weakest.share),
    mentioned: weakest.share.mentioned,
    total: weakest.share.total,
    gapVsBestPp,
    bestEngine: bestVisibility.engine,
    bestShare: formatShare(bestVisibility.share),
    competitorGapPp: weakest.competitorGapPp,
    bestCompetitor: weakest.bestCompetitor,
    bestCompetitorShare: weakest.bestCompetitorShare,
    weakPrompts: weakPromptsForSample(engineRuns, input.active),
    opportunitySources:
      (input.citationAttribution ?? "full") === "none"
        ? []
        : await citationGaps({
            runs: engineRuns,
            brand: input.brand,
            brandEntity: input.brandEntity,
            competitorEntities: input.competitorEntities,
            citationAttribution: input.citationAttribution ?? "full",
            fetchHtml: input.fetchHtml,
          }),
  };
}

function competitiveGapForEngine(input: {
  engineRuns: Run[];
  brandEntity: LandscapeEntity | null;
  competitorEntities: LandscapeEntity[];
}): {
  competitorGapPp: number;
  bestCompetitor: string | null;
  bestCompetitorShare: string;
} {
  const total = input.engineRuns.length;
  if (total === 0) {
    return {
      competitorGapPp: 0,
      bestCompetitor: null,
      bestCompetitorShare: "—",
    };
  }

  const brandMentioned =
    input.brandEntity === null
      ? 0
      : input.engineRuns.filter((run) =>
          mentionsEntity(run.answer, input.brandEntity!),
        ).length;
  const brandRate = brandMentioned / total;

  let bestCompetitor: string | null = null;
  let bestCompetitorMentioned = 0;
  for (const entity of input.competitorEntities) {
    const mentioned = input.engineRuns.filter((run) =>
      mentionsEntity(run.answer, entity),
    ).length;
    if (mentioned === 0) continue;
    if (
      mentioned > bestCompetitorMentioned ||
      (mentioned === bestCompetitorMentioned &&
        bestCompetitor !== null &&
        entity.label.localeCompare(bestCompetitor) < 0) ||
      (mentioned === bestCompetitorMentioned && bestCompetitor === null)
    ) {
      bestCompetitorMentioned = mentioned;
      bestCompetitor = entity.label;
    }
  }

  // No rival mentioned on this engine → no competitive signal (fall back to visibility).
  if (bestCompetitor === null) {
    return {
      competitorGapPp: 0,
      bestCompetitor: null,
      bestCompetitorShare: "—",
    };
  }

  const bestCompetitorRate = bestCompetitorMentioned / total;
  return {
    competitorGapPp: Math.round((brandRate - bestCompetitorRate) * 1000) / 10,
    bestCompetitor,
    bestCompetitorShare: formatShare({
      mentioned: bestCompetitorMentioned,
      total,
    }),
  };
}

export function combinedOpportunitySources(input: {
  runSources: OpportunitySource[];
  discovered: OpportunitySource[];
  limit?: number;
}): OpportunitySource[] {
  return mergeOpportunitySources(
    input.runSources,
    input.discovered,
    input.limit ?? 40,
  );
}

export function mergeOpportunitySources(
  left: OpportunitySource[],
  right: OpportunitySource[],
  limit = 40,
): OpportunitySource[] {
  type Acc = {
    competitorMentions: number;
    competitors: Set<string>;
    brandMentions: number;
    brandDomainHits: number;
    exampleTitle: string;
    exampleUrl: string;
    origins: Set<OpportunityOrigin>;
    contactEmail: string | null;
    contactFormUrl: string | null;
    contacts: OpportunityContact[];
  };
  const hosts = new Map<string, Acc>();

  for (const row of [...left, ...right]) {
    const current = hosts.get(row.host) ?? {
      competitorMentions: 0,
      competitors: new Set<string>(),
      brandMentions: 0,
      brandDomainHits: 0,
      exampleTitle: row.exampleTitle,
      exampleUrl: row.exampleUrl,
      origins: new Set<OpportunityOrigin>(),
      contactEmail: null,
      contactFormUrl: null,
      contacts: [],
    };
    current.competitorMentions += row.competitorMentions;
    current.brandMentions += row.brandMentions;
    current.brandDomainHits += row.brandDomainHits;
    for (const name of row.competitors) current.competitors.add(name);
    for (const origin of row.origins) current.origins.add(origin);
    if (!current.exampleUrl && row.exampleUrl) {
      current.exampleTitle = row.exampleTitle;
      current.exampleUrl = row.exampleUrl;
    }
    if (!current.contactEmail && row.contactEmail) {
      current.contactEmail = row.contactEmail;
    }
    if (!current.contactFormUrl && row.contactFormUrl) {
      current.contactFormUrl = row.contactFormUrl;
    }
    if (current.contacts.length === 0 && row.contacts.length > 0) {
      current.contacts = row.contacts.slice(0, 1);
    }
    hosts.set(row.host, current);
  }

  return [...hosts.entries()]
    .map(([host, row]) => ({
      host,
      competitorMentions: row.competitorMentions,
      competitors: [...row.competitors].sort((a, b) => a.localeCompare(b)),
      brandMentions: row.brandMentions,
      brandDomainHits: row.brandDomainHits,
      exampleTitle: row.exampleTitle,
      exampleUrl: row.exampleUrl,
      origins: [...row.origins].sort(),
      contactEmail: row.contactEmail,
      contactFormUrl: row.contactFormUrl,
      contacts: row.contacts.slice(0, 1),
    }))
    .filter((row) => row.brandMentions === 0 && row.brandDomainHits === 0)
    .sort((a, b) => {
      if (b.competitorMentions !== a.competitorMentions) {
        return b.competitorMentions - a.competitorMentions;
      }
      if (b.competitors.length !== a.competitors.length) {
        return b.competitors.length - a.competitors.length;
      }
      return a.host.localeCompare(b.host);
    })
    .slice(0, limit);
}

function weakPromptsForSample(okRuns: Run[], active: Prompt[]): WeakPrompt[] {
  const byPrompt = new Map<
    string,
    { mentioned: number; total: number; text: string }
  >();
  for (const prompt of active) {
    byPrompt.set(prompt.id, { mentioned: 0, total: 0, text: prompt.text });
  }
  for (const run of okRuns) {
    const row = byPrompt.get(run.promptId);
    if (!row) continue;
    row.total += 1;
    if (run.mentioned) row.mentioned += 1;
    row.text = run.promptText || row.text;
  }
  return [...byPrompt.entries()]
    .map(([promptId, row]) => ({
      promptId,
      text: row.text,
      mentioned: row.mentioned,
      total: row.total,
      share: formatShare({ mentioned: row.mentioned, total: row.total }),
    }))
    .filter((row) => row.total > 0)
    .sort((left, right) => {
      const leftRate = left.mentioned / left.total;
      const rightRate = right.mentioned / right.total;
      if (leftRate !== rightRate) return leftRate - rightRate;
      return left.text.localeCompare(right.text);
    })
    .slice(0, 8);
}

async function citationGaps(input: {
  runs: Run[];
  brand: BrandSettings;
  brandEntity: LandscapeEntity | null;
  competitorEntities: LandscapeEntity[];
  citationAttribution: CitationAttributionMode;
  fetchHtml?: (url: string) => Promise<string>;
}): Promise<OpportunitySource[]> {
  type Acc = {
    competitorMentions: number;
    competitors: Set<string>;
    brandMentions: number;
    brandDomainHits: number;
    exampleTitle: string;
    exampleUrl: string;
  };
  const hosts = new Map<string, Acc>();
  const budget =
    input.citationAttribution === "full" ? createCitationFetchBudget() : null;

  for (const run of input.runs) {
    if (run.citations.length === 0) continue;
    const brandMentioned =
      input.brandEntity !== null
        ? mentionsEntity(run.answer, input.brandEntity)
        : answerMentionsBrand(run.answer, brandAliases(input.brand));
    const candidateEntities = input.competitorEntities.filter((entity) =>
      mentionsEntity(run.answer, entity),
    );
    const urls = run.citations.map((citation) => citation.url);
    const brandDomainHit = input.brand.domains.some((domain) =>
      sourceMatchesDomain(run.answer, urls, domain),
    );

    for (const citation of run.citations) {
      const host = hostnameOf(citation.url);
      if (!host) continue;
      if (isCompetitorOwnedHost(host, input.brand)) continue;

      // Only opportunity-relevant when the answer named at least one rival.
      if (candidateEntities.length === 0) continue;

      const attributed = budget
        ? await competitorsForCitationWithFetch({
            citation,
            candidates: candidateEntities,
            citationCountInAnswer: run.citations.length,
            budget,
            fetchHtml: input.fetchHtml,
          })
        : competitorsForCitation({
            citation,
            candidates: candidateEntities,
            citationCountInAnswer: run.citations.length,
          });

      const current = hosts.get(host) ?? {
        competitorMentions: 0,
        competitors: new Set<string>(),
        brandMentions: 0,
        brandDomainHits: 0,
        exampleTitle: citation.title || host,
        exampleUrl: citation.url,
      };
      // Keep the citation host even when no rival is attributed to this link.
      if (attributed.length > 0) {
        current.competitorMentions += 1;
        for (const name of attributed) current.competitors.add(name);
      }
      if (brandMentioned) current.brandMentions += 1;
      if (brandDomainHit) current.brandDomainHits += 1;
      if (
        !current.exampleUrl ||
        preferDeeperExampleUrl(current.exampleUrl, citation.url)
      ) {
        current.exampleTitle = citation.title || host;
        current.exampleUrl = citation.url;
      }
      hosts.set(host, current);
    }
  }

  return [...hosts.entries()]
    .map(([host, row]) => ({
      host,
      competitorMentions: row.competitorMentions,
      competitors: [...row.competitors].sort((left, right) =>
        left.localeCompare(right),
      ),
      brandMentions: row.brandMentions,
      brandDomainHits: row.brandDomainHits,
      exampleTitle: row.exampleTitle,
      exampleUrl: row.exampleUrl,
      origins: ["run" as const],
      ...emptyOpportunityContacts(),
    }))
    .filter((row) => row.brandMentions === 0 && row.brandDomainHits === 0)
    .sort((left, right) => {
      if (right.competitorMentions !== left.competitorMentions) {
        return right.competitorMentions - left.competitorMentions;
      }
      if (right.competitors.length !== left.competitors.length) {
        return right.competitors.length - left.competitors.length;
      }
      return left.host.localeCompare(right.host);
    })
    .slice(0, 40);
}

function mentionsEntity(text: string, entity: LandscapeEntity): boolean {
  return entity.aliases.some((alias) => answerMentionsAlias(text, alias));
}

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}
