import { eq } from "drizzle-orm";
import {
  type BrandSettings,
  type Competitor,
  DEFAULT_BRAND,
  emptyCompetitor,
  normalizeCompetitors,
  uniqueColors,
} from "@/lib/brand-fields";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import {
  ensureWorkspace,
  renameWorkspaceToCompany,
  withWorkspace,
} from "@/lib/workspace";

export async function readBrand(): Promise<BrandSettings> {
  const { workspace } = await ensureWorkspace();
  const brand = normalizeBrand(workspace.brand);
  if (!brand.companyName.trim() && workspace.name?.trim()) {
    return { ...brand, companyName: workspace.name.trim() };
  }
  return brand;
}

export async function setCompanyName(value: string): Promise<void> {
  const name = requireName(value);
  await updateBrand((brand) => {
    brand.companyName = name;
  });
  await renameWorkspaceToCompany(name);
}

export async function addProductName(value: string): Promise<void> {
  await updateBrand((brand) => {
    const name = requireName(value);
    if (
      sameText(brand.companyName, name) ||
      brand.productNames.some((item) => sameText(item, name))
    ) {
      throw new Error("That name is already in the list.");
    }
    brand.productNames.push(name);
  });
}

export async function removeProductName(value: string): Promise<void> {
  await updateBrand((brand) => {
    brand.productNames = brand.productNames.filter((item) => item !== value);
  });
}

export async function addBrandDomain(value: string): Promise<void> {
  await updateBrand((brand) => {
    const domain = requireDomain(value);
    if (brand.domains.some((item) => item === domain)) {
      throw new Error("That domain is already in the list.");
    }
    brand.domains.push(domain);
  });
}

export async function removeBrandDomain(value: string): Promise<void> {
  await updateBrand((brand) => {
    brand.domains = brand.domains.filter((item) => item !== value);
  });
}

export async function addCompetitor(value: string): Promise<void> {
  await updateBrand((brand) => {
    const name = requireName(value);
    if (brand.competitors.some((item) => sameText(item.name, name))) {
      throw new Error("That name is already in the list.");
    }
    brand.competitors.push(emptyCompetitor(name));
  });
}

export async function removeCompetitor(value: string): Promise<void> {
  await updateBrand((brand) => {
    brand.competitors = brand.competitors.filter(
      (item) => !sameText(item.name, value),
    );
  });
}

export async function addCompetitorDomain(
  competitorName: string,
  value: string,
): Promise<void> {
  let fetchDomain: string | null = null;
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const domain = requireDomain(value);
    if (competitor.domains.includes(domain)) {
      throw new Error("That domain is already in the list.");
    }
    competitor.domains.push(domain);
    if (!competitor.brandColor) {
      fetchDomain = competitor.domains[0] ?? domain;
    }
  });
  if (fetchDomain) {
    await resolveCompetitorBrandColor(competitorName, fetchDomain);
  }
}

export async function removeCompetitorDomain(
  competitorName: string,
  value: string,
): Promise<void> {
  let refetchDomain: string | null = null;
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const domain = requireDomain(value);
    const wasPrimary = competitor.domains[0] === domain;
    competitor.domains = competitor.domains.filter((item) => item !== domain);
    if (competitor.domains.length === 0) {
      competitor.brandColor = null;
      competitor.brandColorHistory = [];
      return;
    }
    if (wasPrimary) {
      competitor.brandColor = null;
      refetchDomain = competitor.domains[0] ?? null;
    }
  });
  if (refetchDomain) {
    await resolveCompetitorBrandColor(competitorName, refetchDomain);
  }
}

/** Infer CTA color once when missing; no-op if a color is already chosen. */
export async function ensureCompetitorBrandColor(
  competitorName: string,
): Promise<void> {
  let fetchDomain: string | null = null;
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    if (competitor.brandColor || competitor.domains.length === 0) return;
    fetchDomain = competitor.domains[0] ?? null;
  });
  if (fetchDomain) {
    await resolveCompetitorBrandColor(competitorName, fetchDomain, {
      clearIfMissing: true,
    });
  }
}

/** Force a new fetch from the primary domain and remember it in history. */
export async function refetchCompetitorBrandColor(
  competitorName: string,
): Promise<void> {
  let fetchDomain: string | null = null;
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    if (competitor.domains.length === 0) {
      throw new Error("Add a website before refetching the color.");
    }
    fetchDomain = competitor.domains[0] ?? null;
  });
  if (fetchDomain) {
    await resolveCompetitorBrandColor(competitorName, fetchDomain, {
      clearIfMissing: false,
      selectNew: true,
    });
  }
}

/** Pick an active color from the saved history (or any valid hex). */
export async function selectCompetitorBrandColor(
  competitorName: string,
  value: string,
): Promise<void> {
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const color = uniqueColors([value])[0];
    if (!color) throw new Error("Pick a valid color.");
    competitor.brandColor = color;
    competitor.brandColorHistory = uniqueColors([
      color,
      ...competitor.brandColorHistory,
    ]);
  });
}

/** Remove a color from the saved history. */
export async function removeCompetitorBrandColor(
  competitorName: string,
  value: string,
): Promise<void> {
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const color = uniqueColors([value])[0];
    if (!color) throw new Error("Pick a valid color.");
    competitor.brandColorHistory = competitor.brandColorHistory.filter(
      (item) => item !== color,
    );
    if (competitor.brandColor === color) {
      competitor.brandColor = competitor.brandColorHistory[0] ?? null;
    }
  });
}

async function resolveCompetitorBrandColor(
  competitorName: string,
  domain: string,
  options?: { clearIfMissing?: boolean; selectNew?: boolean },
): Promise<void> {
  const { fetchBrandColorsFromDomain, firstDistinctBrandColor } = await import(
    "@/lib/brand-color"
  );

  let exclude: string[] = [];
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    exclude = [...competitor.brandColorHistory];
  });

  const fetched = await fetchBrandColorsFromDomain(domain, {
    companyName: competitorName,
    exclude: options?.selectNew ? exclude : [],
  });

  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    if (competitor.domains.length === 0) {
      competitor.brandColor = null;
      competitor.brandColorHistory = [];
      return;
    }
    if (fetched.length > 0) {
      if (options?.selectNew) {
        // Prefer a different hue first; only then fall back to another unused shade.
        const known = new Set(competitor.brandColorHistory);
        const next =
          firstDistinctBrandColor(fetched, competitor.brandColorHistory) ??
          fetched.find((color) => !known.has(color)) ??
          null;
        if (next) {
          competitor.brandColorHistory = uniqueColors([
            next,
            ...competitor.brandColorHistory,
          ]);
          competitor.brandColor = next;
        }
        return;
      }
      const first = fetched[0] ?? null;
      if (first) {
        competitor.brandColorHistory = uniqueColors([
          first,
          ...competitor.brandColorHistory,
        ]);
        if (!competitor.brandColor) competitor.brandColor = first;
      }
      return;
    }
    // No inventing colors — charts keep using the fixed palette via colorForName.
    if (options?.clearIfMissing && !competitor.brandColor) {
      competitor.brandColor = null;
    }
  });
}

export async function addCompetitorAlias(
  competitorName: string,
  value: string,
): Promise<void> {
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const alias = requireName(value);
    if (sameText(competitor.name, alias)) {
      throw new Error("That matches the competitor name.");
    }
    if (competitor.aliases.some((item) => sameText(item, alias))) {
      throw new Error("That name is already in the list.");
    }
    competitor.aliases.push(alias);
  });
}

export async function removeCompetitorAlias(
  competitorName: string,
  value: string,
): Promise<void> {
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    competitor.aliases = competitor.aliases.filter(
      (item) => !sameText(item, value),
    );
  });
}

async function updateBrand(
  change: (brand: BrandSettings) => void,
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const brand = normalizeBrand(workspace.brand);
    if (!brand.companyName.trim() && workspace.name?.trim()) {
      brand.companyName = workspace.name.trim();
    }
    change(brand);

    const db = getDb();
    await db
      .update(workspaces)
      .set({ brand })
      .where(eq(workspaces.clerkOrgId, workspace.clerkOrgId));
  });
}

export function normalizeBrand(value: unknown): BrandSettings {
  if (!isRecord(value)) {
    return {
      companyName: DEFAULT_BRAND.companyName,
      productNames: [...DEFAULT_BRAND.productNames],
      domains: [...DEFAULT_BRAND.domains],
      competitors: [...DEFAULT_BRAND.competitors],
    };
  }
  const companyName =
    typeof value.companyName === "string"
      ? value.companyName.trim().replace(/\s+/g, " ")
      : "";
  const rawProducts = Array.isArray(value.productNames)
    ? value.productNames
    : Array.isArray(value.names)
      ? value.names
      : [];
  return {
    companyName,
    productNames: rawProducts.map((item) => requireName(item)),
    domains: Array.isArray(value.domains)
      ? value.domains.map((item) => requireDomain(item))
      : [],
    competitors: normalizeCompetitors(value.competitors),
  };
}

function requireCompetitor(
  brand: BrandSettings,
  competitorName: string,
): Competitor {
  const competitor = brand.competitors.find((item) =>
    sameText(item.name, competitorName),
  );
  if (!competitor) throw new Error("That competitor was not found.");
  return competitor;
}

function requireName(value: unknown): string {
  if (typeof value !== "string") throw new Error("A name is required.");
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length === 0) throw new Error("A name is required.");
  if (name.length > 80)
    throw new Error("A name must be 80 characters or fewer.");
  return name;
}

function requireDomain(value: unknown): string {
  if (typeof value !== "string") throw new Error("A domain is required.");
  let domain = value.trim().toLowerCase();
  domain = domain.replace(/^https?:\/\//, "");
  domain = domain.replace(/^www\./, "");
  domain = domain.split("/")[0] ?? "";
  domain = domain.split("?")[0] ?? "";
  domain = domain.split("#")[0] ?? "";
  domain = domain.replace(/:\d+$/, "");
  domain = domain.replace(/\.$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) {
    throw new Error("Enter a domain like yourdomain.com.");
  }
  return domain;
}

function sameText(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) === 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
