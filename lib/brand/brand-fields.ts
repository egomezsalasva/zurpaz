import { isTemporaryOrgName } from "@/lib/workspace/org-name";

export type Competitor = {
  /** Primary display name; also searched in answers. */
  name: string;
  /** Websites / domains (metadata; not used for mention detection). */
  domains: string[];
  /** Product names, other company names, etc. searched in answers. */
  aliases: string[];
  /** Optional chart color (`#rrggbb`). Null uses the default palette. */
  color: string | null;
};

export type BrandSettings = {
  /** Company / workspace display name; also searched in answers. */
  companyName: string;
  /** Product names / aliases searched in answers. */
  productNames: string[];
  domains: string[];
  competitors: Competitor[];
  /** Optional company chart color (`#rrggbb`). Null uses the default palette. */
  color: string | null;
};

/** Empty workspace defaults (no demo brand). */
export const DEFAULT_BRAND: BrandSettings = {
  companyName: "",
  productNames: [],
  domains: [],
  competitors: [],
  color: null,
};

/** Company + product names for mention detection (deduped, order preserved). */
export function brandAliases(brand: BrandSettings): string[] {
  return uniqueNames([brand.companyName, ...brand.productNames]).filter(
    (name) => !isTemporaryOrgName(name),
  );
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
  return { name, domains: [], aliases: [], color: null };
}

/** Normalize a hex color to `#rrggbb`, or null if empty/invalid. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  const hex = raw.startsWith("#") ? raw.slice(1) : raw;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    const [r, g, b] = hex;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return `#${hex.toLowerCase()}`;
  }
  return null;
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
  return { name, domains, aliases, color: normalizeHexColor(value.color) };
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
