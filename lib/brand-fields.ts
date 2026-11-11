export type Competitor = {
  /** Primary display name; also searched in answers. */
  name: string;
  /** Websites / domains (metadata; not used for mention detection). */
  domains: string[];
  /** Product names, other company names, etc. searched in answers. */
  aliases: string[];
  /** Active brand/action color (`#rrggbb`), if chosen/resolved. */
  brandColor: string | null;
  /** Previously fetched colors the user can pick from (newest first). */
  brandColorHistory: string[];
};

export type BrandSettings = {
  /** Company / workspace display name; also searched in answers. */
  companyName: string;
  /** Product names / aliases searched in answers. */
  productNames: string[];
  domains: string[];
  competitors: Competitor[];
};

/** Empty workspace defaults (no demo brand). */
export const DEFAULT_BRAND: BrandSettings = {
  companyName: "",
  productNames: [],
  domains: [],
  competitors: [],
};

/** Company + product names for mention detection (deduped, order preserved). */
export function brandAliases(brand: BrandSettings): string[] {
  return uniqueNames([brand.companyName, ...brand.productNames]);
}

export function hasBrandIdentity(brand: BrandSettings): boolean {
  return brandAliases(brand).length > 0;
}

/** Primary competitor labels for UI / SoV columns. */
export function competitorNames(brand: BrandSettings): string[] {
  return brand.competitors.map((item) => item.name);
}

/** Primary name + aliases for mention detection (deduped). */
export function competitorAliases(competitor: Competitor): string[] {
  return uniqueNames([competitor.name, ...competitor.aliases]);
}

/** All competitor mention strings across the brand. */
export function allCompetitorAliases(brand: BrandSettings): string[] {
  return uniqueNames(
    brand.competitors.flatMap((competitor) => competitorAliases(competitor)),
  );
}

export function emptyCompetitor(name: string): Competitor {
  return {
    name,
    domains: [],
    aliases: [],
    brandColor: null,
    brandColorHistory: [],
  };
}

/** Migrate legacy `string[]` (and older split fields) into Competitor objects. */
export function normalizeCompetitors(value: unknown): Competitor[] {
  if (!Array.isArray(value)) return [];
  const out: Competitor[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const competitor = normalizeCompetitor(item);
    if (!competitor) continue;
    const key = competitor.name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(competitor);
  }
  return out;
}

function normalizeCompetitor(value: unknown): Competitor | null {
  if (typeof value === "string") {
    const name = value.trim().replace(/\s+/g, " ");
    if (!name) return null;
    return emptyCompetitor(name);
  }
  if (!isRecord(value) || typeof value.name !== "string") return null;
  const name = value.name.trim().replace(/\s+/g, " ");
  if (!name) return null;
  const domains = Array.isArray(value.domains)
    ? uniqueStrings(
        value.domains.filter(
          (item): item is string => typeof item === "string",
        ),
      )
    : [];
  const fromAliases = Array.isArray(value.aliases)
    ? value.aliases.filter((item): item is string => typeof item === "string")
    : [];
  const fromProducts = Array.isArray(value.productNames)
    ? value.productNames.filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const fromOther = Array.isArray(value.otherNames)
    ? value.otherNames.filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const aliases = uniqueNames([
    ...fromAliases,
    ...fromProducts,
    ...fromOther,
  ]).filter(
    (alias) =>
      alias.localeCompare(name, undefined, { sensitivity: "accent" }) !== 0,
  );
  const brandColor = parseBrandColor(value.brandColor);
  const historyRaw = Array.isArray(value.brandColorHistory)
    ? value.brandColorHistory
    : [];
  const brandColorHistory = uniqueColors([
    ...(brandColor ? [brandColor] : []),
    ...historyRaw,
  ]);
  return { name, domains, aliases, brandColor, brandColorHistory };
}

function parseBrandColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().match(/^#([0-9a-fA-F]{6})$/)?.[1];
  if (!hex) return null;
  return `#${hex.toLowerCase()}`;
}

const MAX_BRAND_COLOR_HISTORY = 8;

export function uniqueColors(values: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const color = parseBrandColor(value);
    if (!color || seen.has(color)) continue;
    seen.add(color);
    out.push(color);
    if (out.length >= MAX_BRAND_COLOR_HISTORY) break;
  }
  return out;
}

function uniqueNames(names: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function uniqueStrings(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
