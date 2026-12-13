import { eq } from "drizzle-orm";
import {
  type BrandSettings,
  type Competitor,
  DEFAULT_BRAND,
  emptyCompetitor,
  normalizeCompetitors,
  normalizeHexColor,
} from "@/lib/brand/brand-fields";
import { otherEntityColors, pickDistinctColor } from "@/lib/brand/competitors";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { isTemporaryOrgName } from "@/lib/workspace/org-name";
import {
  ensureWorkspace,
  renameWorkspaceToCompany,
  withWorkspace,
} from "@/lib/workspace/workspace";

export async function readBrand(): Promise<BrandSettings> {
  const { workspace } = await ensureWorkspace();
  const brand = normalizeBrand(workspace.brand);
  const workspaceName = workspace.name?.trim() ?? "";
  if (
    !brand.companyName.trim() &&
    workspaceName &&
    !isTemporaryOrgName(workspaceName)
  ) {
    return { ...brand, companyName: workspaceName };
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

export async function addCompetitor(value: string): Promise<Competitor> {
  let created: Competitor | null = null;
  await updateBrand((brand) => {
    const name = requireName(value);
    if (brand.competitors.some((item) => sameText(item.name, name))) {
      throw new Error("That name is already in the list.");
    }
    created = {
      ...emptyCompetitor(name),
      color: pickDistinctColor(otherEntityColors(brand)),
    };
    brand.competitors.push(created);
  });
  if (!created) throw new Error("Could not add competitor.");
  return created;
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
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const domain = requireDomain(value);
    if (competitor.domains.includes(domain)) {
      throw new Error("That domain is already in the list.");
    }
    competitor.domains.push(domain);
  });
}

export async function removeCompetitorDomain(
  competitorName: string,
  value: string,
): Promise<void> {
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    const domain = requireDomain(value);
    competitor.domains = competitor.domains.filter((item) => item !== domain);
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

export async function setCompetitorColor(
  competitorName: string,
  value: string,
): Promise<void> {
  await updateBrand((brand) => {
    const competitor = requireCompetitor(brand, competitorName);
    competitor.color = requireColorOrNull(value);
  });
}

export async function setBrandColor(value: string): Promise<void> {
  await updateBrand((brand) => {
    brand.color = requireColorOrNull(value);
  });
}

async function updateBrand(
  change: (brand: BrandSettings) => void,
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const brand = normalizeBrand(workspace.brand);
    const workspaceName = workspace.name?.trim() ?? "";
    if (
      !brand.companyName.trim() &&
      workspaceName &&
      !isTemporaryOrgName(workspaceName)
    ) {
      brand.companyName = workspaceName;
    }
    change(brand);
    await persistBrand(brand, workspace.clerkOrgId);
  });
}

async function persistBrand(
  brand: BrandSettings,
  clerkOrgId?: string,
): Promise<void> {
  if (clerkOrgId) {
    const db = getDb();
    await db
      .update(workspaces)
      .set({ brand })
      .where(eq(workspaces.clerkOrgId, clerkOrgId));
    return;
  }
  await withWorkspace(async ({ workspace }) => {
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
      color: DEFAULT_BRAND.color,
    };
  }
  const rawCompanyName =
    typeof value.companyName === "string"
      ? value.companyName.trim().replace(/\s+/g, " ")
      : "";
  // Never treat Clerk placeholder org labels as a real company name.
  const companyName = isTemporaryOrgName(rawCompanyName) ? "" : rawCompanyName;
  const rawProducts = Array.isArray(value.productNames)
    ? value.productNames
    : Array.isArray(value.names)
      ? value.names
      : [];
  return {
    companyName,
    // Skip invalid entries on read so bad persisted data can't take down pages.
    productNames: softNames(rawProducts),
    domains: Array.isArray(value.domains) ? softDomains(value.domains) : [],
    competitors: normalizeCompetitors(value.competitors),
    color: normalizeHexColor(value.color),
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

function requireColorOrNull(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const color = normalizeHexColor(trimmed);
  if (!color) throw new Error("Enter a color like #0f8f78.");
  return color;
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
  const domain = softDomain(value);
  if (!domain) throw new Error("Enter a domain like yourdomain.com.");
  return domain;
}

function softNames(values: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const name = softName(value);
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function softName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length === 0 || name.length > 80) return null;
  return name;
}

function softDomains(values: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const domain = softDomain(value);
    if (!domain) continue;
    if (seen.has(domain)) continue;
    seen.add(domain);
    out.push(domain);
  }
  return out;
}

function softDomain(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let domain = value.trim().toLowerCase();
  domain = domain.replace(/^https?:\/\//, "");
  domain = domain.replace(/^www\./, "");
  domain = domain.split("/")[0] ?? "";
  domain = domain.split("?")[0] ?? "";
  domain = domain.split("#")[0] ?? "";
  domain = domain.replace(/:\d+$/, "");
  domain = domain.replace(/\.$/, "");
  if (!domain || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return null;
  return domain;
}

function sameText(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) === 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
