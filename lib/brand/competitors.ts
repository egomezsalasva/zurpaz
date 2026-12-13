import {
  type BrandSettings,
  brandAliases,
  type Competitor,
  competitorAliases,
  emptyCompetitor,
} from "@/lib/brand/brand-fields";
import { answerMentionsAlias } from "@/lib/mentions";
import type { Run } from "@/lib/runs/run-fields";
import {
  type EngineShare,
  formatShare,
  runGroupsOf,
} from "@/lib/visibility/visibility";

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

/**
 * Collapsed window of `limit` neighbors around the brand in rate-desc order
 * (2 above / 2 below when possible; clamped at the ends). `above` / `below`
 * are the higher/lower rows revealed on expand; `extra` is both combined.
 */
export function closestShareOfVoiceRows(
  shares: NameShare[],
  brandName: string | undefined,
  limit = 4,
): {
  above: NameShare[];
  preview: NameShare[];
  below: NameShare[];
  extra: NameShare[];
} {
  const previewCount = limit + 1;
  if (shares.length <= previewCount) {
    return { above: [], preview: shares, below: [], extra: [] };
  }

  let start = 0;
  if (brandName) {
    const brandIndex = shares.findIndex((share) =>
      sameName(share.name, brandName),
    );
    if (brandIndex >= 0) {
      const before = Math.floor(limit / 2);
      const after = limit - before;
      start = brandIndex - before;
      let end = brandIndex + after + 1;
      if (start < 0) {
        end -= start;
        start = 0;
      }
      if (end > shares.length) {
        start -= end - shares.length;
        end = shares.length;
      }
      start = Math.max(0, start);
    }
  }

  const end = start + previewCount;
  const above = shares.slice(0, start);
  const preview = shares.slice(start, end);
  const below = shares.slice(end);
  return {
    above,
    preview,
    below,
    extra: [...above, ...below],
  };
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

/** Effective chart colors for every landscape entity except `excludeName`. */
export function otherEntityColors(
  brand: BrandSettings,
  excludeName?: string,
): string[] {
  const names = landscapeEntities(brandAliases(brand), brand.competitors).map(
    (entity) => entity.label,
  );
  const overrides = entityColorsByName(brand, brand.competitors);
  return names
    .filter((name) => !excludeName || !sameName(name, excludeName))
    .map((name) => colorForName(name, names, overrides));
}

/**
 * Pick a saturated chart color that is as far as possible from `used` colors.
 * Never returns an exact hex already in `used`/`avoid`. Prefer unused palette
 * slots, then scan the hue wheel for max minimum RGB distance.
 */
export function pickDistinctColor(
  used: string[],
  avoid: string[] = [],
): string {
  const blockedHex = new Set<string>();
  const blocked: Rgb[] = [];
  for (const value of [...used, ...avoid]) {
    const rgb = parseHexRgb(value);
    if (!rgb) continue;
    blocked.push(rgb);
    blockedHex.add(rgbToHex(rgb));
  }

  let best: string | null = null;
  let bestScore = -1;

  const consider = (candidate: string) => {
    const rgb = parseHexRgb(candidate);
    if (!rgb) return;
    const hex = rgbToHex(rgb);
    if (blockedHex.has(hex)) return;
    const score = minColorDistance(rgb, blocked);
    if (score > bestScore) {
      bestScore = score;
      best = hex;
    }
  };

  for (const candidate of COMPETITOR_COLORS) {
    consider(candidate);
  }

  for (let hue = 0; hue < 360; hue += 6) {
    consider(hslToHex(hue, 72, 42));
    consider(hslToHex(hue, 78, 36));
  }

  if (best) return best;

  // Extremely crowded: still return the farthest candidate even if somehow all
  // exact matches were exhausted (should not happen with the hue scan).
  for (const candidate of COMPETITOR_COLORS) {
    const rgb = parseHexRgb(candidate);
    if (!rgb) continue;
    const score = minColorDistance(rgb, blocked);
    if (score > bestScore) {
      bestScore = score;
      best = rgbToHex(rgb);
    }
  }
  return best ?? COMPETITOR_COLORS[0];
}

type Rgb = { r: number; g: number; b: number };

function parseHexRgb(value: string): Rgb | null {
  const raw = value.trim();
  const hex = raw.startsWith("#") ? raw.slice(1) : raw;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    const [r, g, b] = hex;
    return parseHexRgb(`#${r}${r}${g}${g}${b}${b}`);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

function rgbToHex(color: Rgb): string {
  const toHex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
}

function minColorDistance(color: Rgb, others: Rgb[]): number {
  if (others.length === 0) return Number.POSITIVE_INFINITY;
  let min = Number.POSITIVE_INFINITY;
  for (const other of others) {
    const distance = Math.hypot(
      color.r - other.r,
      color.g - other.g,
      color.b - other.b,
    );
    if (distance < min) min = distance;
  }
  return min;
}

function hslToHex(h: number, s: number, l: number): string {
  const saturation = s / 100;
  const lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [chroma, x, 0];
  else if (h < 120) [r, g, b] = [x, chroma, 0];
  else if (h < 180) [r, g, b] = [0, chroma, x];
  else if (h < 240) [r, g, b] = [0, x, chroma];
  else if (h < 300) [r, g, b] = [x, 0, chroma];
  else [r, g, b] = [chroma, 0, x];
  const toHex = (value: number) =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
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
