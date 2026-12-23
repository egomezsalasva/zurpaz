import {
  auditAiRobotsAllow,
  type RobotsAllowAudit,
} from "@/lib/site-audit-robots";
import {
  auditSchemaTypes,
  extractJsonLdTypes,
  type SchemaAudit,
} from "@/lib/site-audit-schema";

export type AuditedPage = {
  url: string;
  title: string;
  summary: string;
  wordCount: number;
};

export type SiteAudit = {
  root: string;
  pages: AuditedPage[];
  errors: string[];
  agentsWithAllow: string[];
  agentsMissingAllow: string[];
  schemaTypes: string[];
  missingPrioritySchemas: string[];
};

const MAX_PAGES_PER_SITE = 30;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_HTML_CHARS = 400_000;
const SUMMARY_CHARS = 900;
const USER_AGENT = "zurpaz/1.0 (+site-audit)";

/** Audit first-party sites from configured brand domains (https://{domain}). */
export async function auditBrandSites(domains: string[]): Promise<SiteAudit[]> {
  const roots = uniqueRoots(domains);
  const audits: SiteAudit[] = [];
  for (const root of roots) {
    audits.push(await auditSite(root));
  }
  return audits;
}

function uniqueRoots(domains: string[]): string[] {
  const roots: string[] = [];
  const seen = new Set<string>();
  for (const raw of domains) {
    const domain = raw.trim().toLowerCase();
    if (!domain) continue;
    const root =
      domain.startsWith("http://") || domain.startsWith("https://")
        ? domain.replace(/\/$/, "")
        : `https://${domain.replace(/\/$/, "")}`;
    if (seen.has(root)) continue;
    seen.add(root);
    roots.push(root);
  }
  return roots;
}

export function formatSiteAuditsForPrompt(audits: SiteAudit[]): string {
  if (audits.length === 0) return "(no site audit)";
  const blocks: string[] = [];
  for (const audit of audits) {
    const lines = [
      `Site: ${audit.root} (${audit.pages.length} pages audited)`,
      ...audit.pages.map(
        (page) =>
          `- ${page.url} | title="${page.title}" | ~${page.wordCount} words | ${page.summary}`,
      ),
      `AI robots.txt Allow: present=[${audit.agentsWithAllow.join(", ") || "none"}]; missing=[${audit.agentsMissingAllow.join(", ") || "none"}]`,
      `JSON-LD schemas found: ${audit.schemaTypes.join(", ") || "none"}`,
      `Missing priority schemas: ${audit.missingPrioritySchemas.join(", ") || "none"}`,
    ];
    if (audit.errors.length > 0) {
      lines.push(`Fetch issues: ${audit.errors.slice(0, 5).join("; ")}`);
    }
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

async function auditSite(root: string): Promise<SiteAudit> {
  const origin = new URL(root).origin;
  const seen = new Set<string>();
  const errors: string[] = [];
  const pages: AuditedPage[] = [];
  const schemaTypes = new Set<string>();

  const robots = await auditRobots(root, errors);
  const seed = await collectSeedUrls(root, errors);
  const queue = [...seed];

  while (queue.length > 0 && pages.length < MAX_PAGES_PER_SITE) {
    const next = queue.shift();
    if (!next) break;
    const normalized = normalizeUrl(next, origin);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);

    let html: string;
    try {
      html = await fetchHtml(normalized);
    } catch (error) {
      errors.push(
        `${normalized}: ${error instanceof Error ? error.message : "fetch failed"}`,
      );
      continue;
    }

    for (const type of extractJsonLdTypes(html)) {
      schemaTypes.add(type);
    }

    const title = extractTitle(html);
    const text = htmlToText(html);
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    pages.push({
      url: normalized,
      title: title || normalized,
      summary: text.slice(0, SUMMARY_CHARS).replace(/\s+/g, " ").trim(),
      wordCount,
    });

    for (const href of extractLinks(html, origin)) {
      const link = normalizeUrl(href, origin);
      if (!link || seen.has(link)) continue;
      if (!sameSite(link, origin)) continue;
      queue.push(link);
    }
  }

  const schemas = summarizeSchemas(root, pages, [...schemaTypes]);
  return {
    root,
    pages,
    errors,
    agentsWithAllow: robots.agentsWithAllow,
    agentsMissingAllow: robots.agentsMissingAllow,
    schemaTypes: schemas.schemaTypes,
    missingPrioritySchemas: schemas.missingPrioritySchemas,
  };
}

async function auditRobots(
  root: string,
  errors: string[],
): Promise<RobotsAllowAudit> {
  const robotsUrl = `${root.replace(/\/$/, "")}/robots.txt`;
  try {
    const text = await fetchText(robotsUrl);
    return auditAiRobotsAllow(text);
  } catch (error) {
    errors.push(
      `${robotsUrl}: ${error instanceof Error ? error.message : "unavailable"}`,
    );
    // No parseable robots.txt → treat AI agents as missing explicit Allow.
    return auditAiRobotsAllow("");
  }
}

function summarizeSchemas(
  root: string,
  pages: AuditedPage[],
  schemaTypes: string[],
): SchemaAudit {
  const looksLikeDocs =
    root.includes("docs.") ||
    root.includes("/docs") ||
    pages.some(
      (page) => page.url.includes("/docs") || page.url.includes("docs."),
    );
  return auditSchemaTypes(schemaTypes, { includeFaq: looksLikeDocs });
}

async function collectSeedUrls(
  root: string,
  errors: string[],
): Promise<string[]> {
  const seeds = new Set<string>([root, root.endsWith("/") ? root : `${root}/`]);
  const sitemapCandidates = [
    `${root.replace(/\/$/, "")}/sitemap.xml`,
    `${root.replace(/\/$/, "")}/sitemap_index.xml`,
  ];
  for (const sitemapUrl of sitemapCandidates) {
    try {
      const xml = await fetchText(sitemapUrl);
      for (const loc of extractSitemapLocs(xml)) {
        if (sameSite(loc, new URL(root).origin)) seeds.add(loc);
      }
    } catch (error) {
      errors.push(
        `${sitemapUrl}: ${error instanceof Error ? error.message : "unavailable"}`,
      );
    }
  }
  return [...seeds];
}

async function fetchHtml(url: string): Promise<string> {
  const raw = await fetchText(url);
  if (raw.length > MAX_HTML_CHARS) return raw.slice(0, MAX_HTML_CHARS);
  return raw;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("text/html") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("xml") &&
    !contentType.includes("text/plain")
  ) {
    throw new Error(`unsupported content-type ${contentType || "unknown"}`);
  }
  return response.text();
}

function extractSitemapLocs(xml: string): string[] {
  const locs: string[] = [];
  const pattern = /<loc>\s*([^<]+?)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml))) {
    const value = match[1]?.trim();
    if (value) locs.push(value);
  }
  return locs.slice(0, MAX_PAGES_PER_SITE * 2);
}

function extractLinks(html: string, origin: string): string[] {
  const hrefs: string[] = [];
  const pattern = /href\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const href = match[1]?.trim();
    if (!href) continue;
    if (
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:")
    ) {
      continue;
    }
    try {
      hrefs.push(new URL(href, origin).toString());
    } catch {
      // ignore bad hrefs
    }
  }
  return hrefs;
}

function extractTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1]?.replace(/\s+/g, " ").trim() ?? "";
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUrl(url: string, origin: string): string | null {
  try {
    const parsed = new URL(url, origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      return null;
    parsed.hash = "";
    // Drop common tracking params
    [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
    ].forEach((key) => parsed.searchParams.delete(key));
    let path = parsed.pathname;
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
    parsed.pathname = path || "/";
    // Skip binaries / assets
    if (
      /\.(pdf|png|jpe?g|gif|svg|webp|css|js|zip|xml)$/i.test(parsed.pathname)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function sameSite(url: string, origin: string): boolean {
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
}
