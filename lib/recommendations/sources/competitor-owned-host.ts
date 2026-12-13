import {
  type BrandSettings,
  competitorAliases,
} from "@/lib/brand/brand-fields";

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");
}

export function hostMatchesListedDomain(host: string, domain: string): boolean {
  const normalizedHost = normalizeHost(host);
  const normalizedDomain = normalizeDomain(domain);
  if (!normalizedDomain) return false;
  return (
    normalizedHost === normalizedDomain ||
    normalizedHost.endsWith(`.${normalizedDomain}`)
  );
}

export function hostLooksLikeCompetitorSite(
  host: string,
  competitor: string,
): boolean {
  const slug = competitor.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (!slug) return false;
  const compact = normalizeHost(host).replace(/[^a-z0-9]+/g, "");
  return compact.includes(slug);
}

/** True when the host is a competitor's own site (settings domain or name-like host). */
export function isCompetitorOwnedHost(
  host: string,
  brand: BrandSettings,
): boolean {
  for (const competitor of brand.competitors) {
    for (const domain of competitor.domains) {
      if (hostMatchesListedDomain(host, domain)) return true;
    }
    for (const name of competitorAliases(competitor)) {
      if (hostLooksLikeCompetitorSite(host, name)) return true;
    }
  }
  return false;
}
