export const PRIORITY_SCHEMA_TYPES = [
  "Organization",
  "WebSite",
  "FAQPage",
] as const;

export const TRACKED_SCHEMA_TYPES = [
  "Organization",
  "WebSite",
  "WebPage",
  "Product",
  "SoftwareApplication",
  "FAQPage",
  "Article",
  "BlogPosting",
  "BreadcrumbList",
] as const;

export type SchemaAudit = {
  schemaTypes: string[];
  missingPrioritySchemas: string[];
};

/** Extract JSON-LD @type values from HTML (including @graph). */
export function extractJsonLdTypes(html: string): string[] {
  const types = new Set<string>();
  const pattern =
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      collectTypes(JSON.parse(raw), types);
    } catch {
      // Ignore invalid JSON-LD blocks.
    }
  }
  return [...types].sort((a, b) => a.localeCompare(b));
}

export function auditSchemaTypes(
  schemaTypes: string[],
  options?: { includeFaq?: boolean },
): SchemaAudit {
  const present = new Set(schemaTypes.map((type) => type.toLowerCase()));
  const missingPrioritySchemas: string[] = [];
  for (const type of PRIORITY_SCHEMA_TYPES) {
    if (type === "FAQPage" && options?.includeFaq === false) continue;
    if (!present.has(type.toLowerCase())) {
      missingPrioritySchemas.push(type);
    }
  }
  const tracked = new Set(
    TRACKED_SCHEMA_TYPES.map((type) => type.toLowerCase()),
  );
  return {
    schemaTypes: schemaTypes.filter((type) => tracked.has(type.toLowerCase())),
    missingPrioritySchemas,
  };
}

function collectTypes(value: unknown, types: Set<string>) {
  if (value == null) return;
  if (Array.isArray(value)) {
    for (const item of value) collectTypes(item, types);
    return;
  }
  if (typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  addTypeValue(record["@type"], types);
  if (record["@graph"] != null) collectTypes(record["@graph"], types);
  for (const nested of Object.values(record)) {
    if (nested && typeof nested === "object") collectTypes(nested, types);
  }
}

function addTypeValue(value: unknown, types: Set<string>) {
  if (typeof value === "string" && value.trim()) {
    types.add(stripSchemaPrefix(value.trim()));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) addTypeValue(item, types);
  }
}

function stripSchemaPrefix(type: string): string {
  return type.replace(/^https?:\/\/schema\.org\//i, "");
}
