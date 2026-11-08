import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { type BrandSettings, DEFAULT_BRAND } from "@/lib/brand-fields";

const dataDir = path.join(process.cwd(), "data");
const brandPath = path.join(dataDir, "brand.json");

let writeTail: Promise<void> = Promise.resolve();

export async function readBrand(): Promise<BrandSettings> {
  await connection();
  try {
    return parseBrand(await readFile(brandPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  const empty: BrandSettings = {
    names: [...DEFAULT_BRAND.names],
    domains: [...DEFAULT_BRAND.domains],
    competitors: [...DEFAULT_BRAND.competitors],
  };
  await writeBrand(empty);
  return empty;
}

export async function addBrandName(value: string): Promise<void> {
  await updateBrand((brand) => {
    const name = requireName(value);
    if (brand.names.some((item) => sameText(item, name))) {
      throw new Error("That name is already in the list.");
    }
    brand.names.push(name);
  });
}

export async function removeBrandName(value: string): Promise<void> {
  await updateBrand((brand) => {
    brand.names = brand.names.filter((item) => item !== value);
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
    if (brand.competitors.some((item) => sameText(item, name))) {
      throw new Error("That name is already in the list.");
    }
    brand.competitors.push(name);
  });
}

export async function removeCompetitor(value: string): Promise<void> {
  await updateBrand((brand) => {
    brand.competitors = brand.competitors.filter((item) => item !== value);
  });
}

async function updateBrand(
  change: (brand: BrandSettings) => void,
): Promise<void> {
  const write = writeTail.then(
    async () => {
      const brand = await readStoredBrand();
      change(brand);
      await writeBrand(brand);
    },
    async () => {
      const brand = await readStoredBrand();
      change(brand);
      await writeBrand(brand);
    },
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function readStoredBrand(): Promise<BrandSettings> {
  try {
    return parseBrand(await readFile(brandPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    return {
      names: [...DEFAULT_BRAND.names],
      domains: [...DEFAULT_BRAND.domains],
      competitors: [...DEFAULT_BRAND.competitors],
    };
  }
}

async function writeBrand(brand: BrandSettings): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.brand-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(brand, null, 2)}\n`);
  try {
    await rename(temporaryPath, brandPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

function parseBrand(raw: string): BrandSettings {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed) || !Array.isArray(parsed.names)) {
    throw new Error("data/brand.json must list names.");
  }
  if (!Array.isArray(parsed.domains)) {
    throw new Error("data/brand.json must list domains.");
  }
  return {
    names: parsed.names.map((item) => requireName(item)),
    domains: parsed.domains.map((item) => requireDomain(item)),
    competitors: Array.isArray(parsed.competitors)
      ? parsed.competitors.map((item) => requireName(item))
      : [],
  };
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

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
