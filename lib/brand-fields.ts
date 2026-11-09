export type BrandSettings = {
  /** Company / workspace display name; also searched in answers. */
  companyName: string;
  /** Product names / aliases searched in answers. */
  productNames: string[];
  domains: string[];
  competitors: string[];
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
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of [brand.companyName, ...brand.productNames]) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export function hasBrandIdentity(brand: BrandSettings): boolean {
  return brandAliases(brand).length > 0;
}
