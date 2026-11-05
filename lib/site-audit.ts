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
};

const SITE_ROOTS = [
  "https://21analytics.co",
  "https://docs.21analytics.ch",
] as const;

const MAX_PAGES_PER_SITE = 30;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_HTML_CHARS = 400_000;
const SUMMARY_CHARS = 900;

export async function auditBrandSites(): Promise<SiteAudit[]> {
  const audits: SiteAudit[] = [];
  for (const root of SITE_ROOTS) {
    audits.push(await auditSite(root));
  }
  return audits;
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

  return { root, pages, errors };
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
      "User-Agent": "21analytics-aeo-tool/1.0 (+site-audit)",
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
