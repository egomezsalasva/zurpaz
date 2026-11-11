import {
  type BrandSettings,
  brandAliases,
  type Competitor,
  competitorAliases,
  emptyCompetitor,
} from "@/lib/brand-fields";
import { answerMentionsAlias } from "@/lib/mentions";
import type { Run } from "@/lib/run-fields";
import { type EngineShare, formatShare, runGroupsOf } from "@/lib/visibility";

export type LandscapeEntity = {
  label: string;
  aliases: string[];
};

export type NameShare = EngineShare & {
  name: string;
};

export type CompetitorSample = {
  sampleId: string;
  startedAt: string;
  total: number;
  rates: Record<string, EngineShare>;
};

export function landscapeEntities(
  brandNames: string[],
  competitors: Array<Competitor | string>,
): LandscapeEntity[] {
  const entities: LandscapeEntity[] = [];
  const brandAliasList = uniqueNames(brandNames);
  if (brandAliasList.length > 0) {
    entities.push({
      label: brandAliasList[0] ?? "Brand",
      aliases: brandAliasList,
    });
  }
  for (const item of competitors) {
    const competitor = typeof item === "string" ? emptyCompetitor(item) : item;
    const aliases = competitorAliases(competitor);
    if (aliases.length === 0) continue;
    const label = competitor.name.trim() || aliases[0] || "";
    if (!label) continue;
    if (brandAliasList.some((alias) => sameName(alias, label))) continue;
    entities.push({ label, aliases });
  }
  return entities;
}

export function entityShare(runs: Run[], entity: LandscapeEntity): NameShare {
  const answered = runs.filter((run) => run.status === "ok");
  return {
    name: entity.label,
    mentioned: answered.filter((run) => mentionsEntity(run.answer, entity))
      .length,
    total: answered.length,
  };
}

export function overallEntityShares(
  runs: Run[],
  entities: LandscapeEntity[],
): NameShare[] {
  return entities
    .map((entity) => entityShare(runs, entity))
    .sort((left, right) => {
      const leftRate = left.total === 0 ? -1 : left.mentioned / left.total;
      const rightRate = right.total === 0 ? -1 : right.mentioned / right.total;
      if (rightRate !== leftRate) return rightRate - leftRate;
      return left.name.localeCompare(right.name);
    });
}

export function competitorSamplesOf(
  runs: Run[],
  entities: LandscapeEntity[],
): CompetitorSample[] {
  return runGroupsOf(runs).map((group) => {
    const answered = group.runs.filter((run) => run.status === "ok");
    const rates: Record<string, EngineShare> = {};
    for (const entity of entities) {
      rates[entity.label] = {
        mentioned: answered.filter((run) => mentionsEntity(run.answer, entity))
          .length,
        total: answered.length,
      };
    }
    return {
      sampleId: group.sampleId,
      startedAt: group.startedAt,
      total: answered.length,
      rates,
    };
  });
}

export function ratePercent(share: EngineShare): number {
  if (share.total === 0) return 0;
  return (share.mentioned / share.total) * 100;
}

export function formatNameShare(share: NameShare): string {
  return formatShare(share);
}

export const COMPETITOR_COLORS = [
  "#0f8f78",
  "#2f6fed",
  "#7c3aed",
  "#db2777",
  "#d97706",
  "#0f766e",
  "#2563eb",
  "#b45309",
  "#4f46e5",
  "#be123c",
] as const;

export function competitorColorsByName(
  competitors: Competitor[],
): Record<string, string> {
  const colors: Record<string, string> = {};
  for (const competitor of competitors) {
    if (competitor.color) colors[competitor.name] = competitor.color;
  }
  return colors;
}

export function entityColorsByName(
  brand: BrandSettings,
  competitors: Competitor[],
): Record<string, string> {
  const colors = competitorColorsByName(competitors);
  const label = brandAliases(brand)[0];
  if (label && brand.color) colors[label] = brand.color;
  return colors;
}

export function colorForName(
  name: string,
  names: string[],
  colors?: Record<string, string>,
): string {
  const override = colors?.[name];
  if (override) return override;
  const index = names.indexOf(name);
  const slot = index < 0 ? 0 : index;
  return COMPETITOR_COLORS[slot % COMPETITOR_COLORS.length];
}

function mentionsEntity(text: string, entity: LandscapeEntity): boolean {
  return entity.aliases.some((alias) => answerMentionsAlias(text, alias));
}

function sameName(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) === 0;
}

function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}
