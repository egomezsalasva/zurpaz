import { inflateSync } from "node:zlib";
import { CHATGPT_MODEL } from "@/lib/models";

const FETCH_TIMEOUT_MS = 8_000;
const AI_TIMEOUT_MS = 45_000;
const MAX_HTML_CHARS = 400_000;
const MAX_CSS_CHARS = 250_000;
const MAX_STYLESHEETS = 3;
const MAX_AI_HINTS = 8;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const VAR_DECL = /(--[a-z0-9-]+)\s*:\s*([^;]+)/gi;

const SKIP_VAR =
  /(gradient|disabled|muted|subtle|soft|quiet|subdued|util|text|foreground|border|stroke|shadow|ring|depth|stop|on-primary|hover|focus|-25\b|-50\b|-75\b|-100\b|-200\b|-900\b|-925\b|-950\b|-975\b)/i;

const CTA_VAR =
  /(?:^|-)(?:cta|cta-background(?:-color)?|cta-bg|action-bg-solid|button-primary(?:-bg)?|btn-primary(?:-bg)?)(?:-color)?$/i;
const BRAND_SCALE_VAR =
  /(brand-500|brand-600|primary-500|primary-600|core-brand-500|core-brand-600)$/i;

const ACTION_VAR = /(cta|primary|brand|action|accent|button)/i;

export type BrandColorFetchOptions = {
  companyName?: string;
  /** Colors already saved — model should prefer different hues. */
  exclude?: string[];
};

/** Fetch homepage + a few stylesheets and pick a usable CTA color. */
export async function fetchBrandColorFromDomain(
  domain: string,
  options?: BrandColorFetchOptions,
): Promise<string | null> {
  const colors = await fetchBrandColorsFromDomain(domain, options);
  return colors[0] ?? null;
}

/**
 * Resolve the main brand/CTA color for a domain (single AI attempt per call).
 */
export async function fetchBrandColorsFromDomain(
  domain: string,
  options?: BrandColorFetchOptions,
): Promise<string[]> {
  const host = domain.trim().toLowerCase();
  if (!host) return [];
  try {
    return await inferBrandColorsWithAi(host, options);
  } catch {
    return [];
  }
}

async function collectHighSignalHints(host: string): Promise<string[]> {
  try {
    const { html, baseUrl } = await fetchHomepage(host);
    const [sheets, faviconColors] = await Promise.all([
      fetchStylesheets(html, baseUrl),
      fetchFaviconColors(html, baseUrl),
    ]);
    return extractBrandColorsFromHtml(html, sheets, [], {
      includeHexFallback: false,
      priorityColors: faviconColors,
    }).slice(0, MAX_AI_HINTS);
  } catch {
    return [];
  }
}

async function inferBrandColorsWithAi(
  domain: string,
  options?: BrandColorFetchOptions,
): Promise<string[]> {
  const key = process.env.OPENAI_KEY;
  if (!key) throw new Error("OPENAI_KEY is not set.");

  const company = options?.companyName?.trim() || domain;
  const exclude = (options?.exclude ?? [])
    .map((color) => color.trim().toLowerCase())
    .filter((color) => /^#[0-9a-f]{6}$/.test(color));
  const hints = await collectHighSignalHints(domain);

  const instruction = [
    exclude.length > 0
      ? "Return ONE alternate official brand color for this company (a real secondary brand color, not a random UI accent)."
      : "Return ONE primary brand color for this company.",
    "Priority (in order):",
    "1) Main logo / favicon / SVG icon mark fill — the brand symbol color.",
    "2) If that is black/white/unavailable, the primary CTA button fill (Sign up / Get started / Contact).",
    "Examples: Stripe ≈ #635bff, HubSpot ≈ #ff7a59, Slack ≈ #4a154b, Mailchimp ≈ #ffe01b.",
    "Do NOT return illustration accents, chart colors, social-network icon colors, hover states, gradient stops, or gray/black/white chrome.",
    "color must be #rrggbb. If you cannot determine a real brand color, return an empty string.",
    hints.length > 0
      ? `High-signal colors scraped from the site (favicon/logo first, then CTA). Prefer one of these when it matches the real brand: ${hints.join(", ")}.`
      : "",
    exclude.length > 0
      ? `Do not return these already saved colors (or near-identical shades): ${exclude.join(", ")}.`
      : "",
    `Company: ${company}`,
    `Website: https://${domain}/`,
    "Return JSON only matching the schema.",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: CHATGPT_MODEL,
      input: instruction,
      store: false,
      reasoning: { effort: "none" },
      tools: [{ type: "web_search" }],
      text: {
        format: {
          type: "json_schema",
          name: "brand_color",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["color"],
            properties: {
              color: { type: "string" },
            },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Brand color AI failed (${response.status}).`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Brand color AI returned invalid JSON.");
  }

  const color = sanitizeAiColor(readAiColor(parsed));
  return color ? [color] : [];
}

function readAiColor(payload: unknown): string {
  const fromOutput = parseJsonObject(extractOutputText(payload));
  if (fromOutput && typeof fromOutput.color === "string") {
    return fromOutput.color;
  }

  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    const outputText =
      typeof record.output_text === "string" ? record.output_text : "";
    const fromTop = parseJsonObject(outputText);
    if (fromTop && typeof fromTop.color === "string") {
      return fromTop.color;
    }
  }

  throw new Error("Brand color AI returned no color.");
}

function sanitizeAiColor(raw: string): string | null {
  const normalized = normalizeCssColor(raw);
  if (!normalized || !isUsableBrandColor(normalized)) return null;
  return normalized;
}

function extractOutputText(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string" && record.output_text.trim()) {
    return record.output_text.trim();
  }
  if (!Array.isArray(record.output)) return "";
  const parts: string[] = [];
  for (const item of record.output) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    if (row.type !== "message" || !Array.isArray(row.content)) continue;
    for (const block of row.content) {
      if (typeof block !== "object" || block === null) continue;
      const content = block as Record<string, unknown>;
      if (content.type === "output_text" && typeof content.text === "string") {
        parts.push(content.text);
      }
    }
  }
  return parts.join("\n").trim();
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

/** First usable CTA candidate. Exported for tests. */
export function extractBrandColorFromHtml(
  html: string,
  stylesheets: string[] = [],
  extraHexes: string[] = [],
  options?: { includeHexFallback?: boolean; priorityColors?: string[] },
): string | null {
  return (
    extractBrandColorsFromHtml(html, stylesheets, extraHexes, options)[0] ??
    null
  );
}

/** All usable CTA candidates in priority order. Exported for tests. */
export function extractBrandColorsFromHtml(
  html: string,
  stylesheets: string[] = [],
  extraHexes: string[] = [],
  options?: { includeHexFallback?: boolean; priorityColors?: string[] },
): string[] {
  const includeHexFallback = options?.includeHexFallback !== false;
  const priorityColors = options?.priorityColors ?? [];
  const cssBlobs = [
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(
      (m) => m[1] ?? "",
    ),
    ...stylesheets,
  ];

  const svgIconColors = extractSvgIconColors(html);
  const themes: string[] = [];
  const ctaVars: string[] = [];
  const brandScaleVars: string[] = [];
  const actionVars: string[] = [];
  const buttonBgs: string[] = [];

  for (const match of html.matchAll(
    /<meta\b[^>]*\bname=["']theme-color["'][^>]*>/gi,
  )) {
    const tag = match[0] ?? "";
    const media = attrValue(tag, "media")?.toLowerCase() ?? "";
    if (media.includes("dark")) continue;
    const content = attrValue(tag, "content");
    if (content) themes.push(content);
  }
  for (const match of html.matchAll(
    /<meta\b[^>]*\bname=["']msapplication-TileColor["'][^>]*>/gi,
  )) {
    const content = attrValue(match[0] ?? "", "content");
    if (content) themes.push(content);
  }
  for (const match of html.matchAll(
    /<link\b[^>]*\brel=["'][^"']*mask-icon[^"']*["'][^>]*>/gi,
  )) {
    const color = attrValue(match[0] ?? "", "color");
    if (color) svgIconColors.push(color);
  }

  for (const css of cssBlobs) {
    VAR_DECL.lastIndex = 0;
    for (const match of css.matchAll(VAR_DECL)) {
      const name = match[1] ?? "";
      const value = match[2]?.trim() ?? "";
      if (!value || SKIP_VAR.test(name) || !ACTION_VAR.test(name)) continue;
      if (CTA_VAR.test(name)) ctaVars.push(value);
      else if (BRAND_SCALE_VAR.test(name)) brandScaleVars.push(value);
      else actionVars.push(value);
    }

    for (const rule of css.matchAll(
      /([^{}]+)\{([^{}]*background(?:-color)?\s*:\s*([^;}{]+)[^{}]*)\}/gi,
    )) {
      const selector = (rule[1] ?? "").toLowerCase();
      const value = rule[3]?.trim();
      if (!value) continue;
      if (
        /(?:btn|button)[^{]*primary|primary[^{]*(?:btn|button)|\bcta\b/.test(
          selector,
        )
      ) {
        buttonBgs.push(value);
      }
    }
  }

  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string) => {
    const normalized = normalizeCssColor(raw);
    if (!normalized || !isUsableBrandColor(normalized) || seen.has(normalized))
      return;
    seen.add(normalized);
    out.push(normalized);
  };

  // Priority: favicon → logo/SVG → CTA → theme-color → other brand tokens
  for (const raw of [
    ...priorityColors,
    ...svgIconColors,
    ...ctaVars,
    ...buttonBgs,
    ...themes,
    ...brandScaleVars,
    ...actionVars,
  ]) {
    push(raw);
  }

  if (includeHexFallback) {
    // Optional: saturated hex literals when structured signals are missing.
    const hexScores = new Map<string, number>();
    const countHex = (value: string) => {
      const hex = value.startsWith("#")
        ? value.toLowerCase()
        : `#${value.toLowerCase()}`;
      if (!/^#[0-9a-f]{6}$/.test(hex) || !isUsableBrandColor(hex)) return;
      hexScores.set(hex, (hexScores.get(hex) ?? 0) + 1);
    };
    for (const blob of [...cssBlobs, html]) {
      for (const match of blob.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
        countHex(match[0] ?? "");
      }
    }
    for (const hex of extraHexes) countHex(hex);
    const rankedHex = [...hexScores.entries()]
      .map(([hex, count]) => ({
        hex,
        score: colorActionScore(hex) + count * 0.15,
      }))
      .sort((a, b) => b.score - a.score)
      .map((item) => item.hex);
    for (const hex of rankedHex) push(hex);
  }

  return out;
}

/** Pull fill/stroke colors from early / logo-like SVGs on the page. */
function extractSvgIconColors(html: string): string[] {
  const head = html.slice(0, 260_000);
  const colors: string[] = [];

  for (const match of head.matchAll(
    /<(?:a|div|span|header|nav)\b[^>]*(?:logo|brand)[^>]*>[\s\S]{0,6000}?<svg\b[\s\S]{0,12000}?<\/svg>/gi,
  )) {
    const svg = match[0]?.match(/<svg\b[\s\S]*?<\/svg>/i)?.[0];
    if (svg) colors.push(...extractColorsFromSvgText(svg));
  }

  for (const match of head.matchAll(/<svg\b[\s\S]{0,8000}?<\/svg>/gi)) {
    colors.push(...extractColorsFromSvgText(match[0] ?? ""));
    if (colors.length >= 40) break;
  }

  // Many sites ship the logo as <img src="data:image/svg+xml;base64,...">.
  for (const match of head.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0] ?? "";
    const src = attrValue(tag, "src");
    if (!src?.startsWith("data:image/svg+xml")) continue;
    const className = attrValue(tag, "class")?.toLowerCase() ?? "";
    const alt = attrValue(tag, "alt")?.toLowerCase() ?? "";
    const looksLogo =
      className.includes("logo") ||
      className.includes("brand") ||
      alt.includes("logo") ||
      /logo|brand/i.test(tag);
    if (!looksLogo && colors.length > 0) continue;
    colors.push(...colorsFromDataUrl(src));
  }

  return colors;
}

export function normalizeCssColor(value: string): string | null {
  let raw = value.trim();
  try {
    if (/%[0-9a-f]{2}/i.test(raw)) raw = decodeURIComponent(raw);
  } catch {
    // keep original
  }
  raw = raw.trim().toLowerCase();
  if (
    !raw ||
    raw === "transparent" ||
    raw === "inherit" ||
    raw === "currentcolor" ||
    raw === "none" ||
    raw.startsWith("var(")
  ) {
    return null;
  }

  const hex3 = raw.match(/^#([0-9a-f]{3})$/i)?.[1];
  if (hex3 && hex3.length === 3) {
    const [r, g, b] = hex3;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const hex6 = raw.match(/^#([0-9a-f]{6})\b/i)?.[1];
  if (hex6) return `#${hex6}`;
  const hex8 = raw.match(/^#([0-9a-f]{8})\b/i)?.[1];
  if (hex8) {
    const rgb = hex8.slice(0, 6);
    const alpha = Number.parseInt(hex8.slice(6, 8), 16) / 255;
    // Ignore translucent tints — CTAs are solid fills.
    if (alpha < 0.92) return null;
    return `#${rgb}`;
  }

  const rgb = raw.match(
    /^rgba?\(\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i,
  );
  if (rgb) {
    const r = channel(rgb[1] ?? "");
    const g = channel(rgb[2] ?? "");
    const b = channel(rgb[3] ?? "");
    if (rgb[4] !== undefined) {
      const a = alphaChannel(rgb[4]);
      if (a < 0.5) return null;
    }
    if (r === null || g === null || b === null) return null;
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  return null;
}

/** Reject near-black, near-white, and gray (not a CTA). */
export function isUsableBrandColor(hex: string): boolean {
  const rgb = parseHex(hex);
  if (!rgb) return false;
  const { r, g, b } = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const saturation = max === 0 ? 0 : (max - min) / max;
  if (luminance < 0.08 || luminance > 0.95) return false;
  if (saturation < 0.12) return false;
  return true;
}

/** Higher = more likely an action/CTA fill than a muted UI chrome color. */
function colorActionScore(hex: string): number {
  const hsl = toHsl(hex);
  if (!hsl) return 0;
  const mid = 1 - Math.abs(hsl.l - 0.45) * 2;
  return hsl.s * 2 + mid;
}

/** True when colors are the same family / shade (not a meaningfully new pick). */
export function isSimilarBrandColor(left: string, right: string): boolean {
  if (left.toLowerCase() === right.toLowerCase()) return true;
  const a = toHsl(left);
  const b = toHsl(right);
  if (!a || !b) return false;
  const distance = rgbDistance(left, right);
  if (distance !== null && distance < 48) return true;
  // Low-sat: rely on RGB distance only.
  if (a.s < 0.22 || b.s < 0.22) return distance !== null && distance < 70;
  const hueDelta = Math.min(Math.abs(a.h - b.h), 360 - Math.abs(a.h - b.h));
  // Same hue family counts as a shade, even if lighter/darker.
  return hueDelta <= 30;
}

/** First candidate that is not a shade of any known color. */
export function firstDistinctBrandColor(
  candidates: string[],
  known: string[],
): string | null {
  for (const candidate of candidates) {
    if (known.some((color) => isSimilarBrandColor(candidate, color))) continue;
    return candidate;
  }
  return null;
}

/** Fetch favicon / apple-touch-icon and pull usable brand colors. */
export async function fetchFaviconColors(
  html: string,
  baseUrl: URL,
): Promise<string[]> {
  const urls = collectFaviconUrls(html, baseUrl).slice(0, 5);
  const colors: string[] = [];
  await Promise.all(
    urls.map(async (url) => {
      try {
        const found = await colorsFromFaviconUrl(url);
        colors.push(...found);
      } catch {
        // ignore favicon failures
      }
    }),
  );
  return colors;
}

function collectFaviconUrls(html: string, baseUrl: URL): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const add = (href: string | null | undefined) => {
    if (!href) return;
    try {
      const absolute = href.startsWith("data:")
        ? href
        : new URL(href, baseUrl).href;
      if (seen.has(absolute)) return;
      seen.add(absolute);
      urls.push(absolute);
    } catch {
      // ignore bad URLs
    }
  };

  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0] ?? "";
    const rel = attrValue(tag, "rel")?.toLowerCase() ?? "";
    if (
      !rel.includes("icon") &&
      !rel.includes("apple-touch-icon") &&
      !rel.includes("mask-icon")
    ) {
      continue;
    }
    add(attrValue(tag, "href"));
  }

  // External / data SVG logos referenced by <img>.
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0] ?? "";
    const src = attrValue(tag, "src");
    if (!src) continue;
    const className = attrValue(tag, "class")?.toLowerCase() ?? "";
    const alt = attrValue(tag, "alt")?.toLowerCase() ?? "";
    const looksLogo =
      className.includes("logo") ||
      className.includes("brand") ||
      alt.includes("logo") ||
      /logo|brand/i.test(src);
    if (!looksLogo) continue;
    if (src.startsWith("data:image/svg+xml") || /\.svg(?:$|\?)/i.test(src)) {
      add(src);
    }
  }

  add(new URL("/favicon.ico", baseUrl).href);
  add(new URL("/favicon.svg", baseUrl).href);
  add(new URL("/apple-touch-icon.png", baseUrl).href);
  return urls;
}

async function colorsFromFaviconUrl(url: string): Promise<string[]> {
  if (url.startsWith("data:")) {
    return colorsFromDataUrl(url);
  }

  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      Accept: "image/svg+xml,image/png,image/*,*/*;q=0.8",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return [];
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > 1_500_000) return [];

  if (
    contentType.includes("svg") ||
    url.toLowerCase().includes(".svg") ||
    bytes.toString("utf8", 0, Math.min(bytes.length, 200)).includes("<svg")
  ) {
    return extractColorsFromSvgText(bytes.toString("utf8"));
  }

  if (
    contentType.includes("png") ||
    url.toLowerCase().includes(".png") ||
    isPng(bytes)
  ) {
    const color = dominantColorFromPng(bytes);
    return color ? [color] : [];
  }

  return [];
}

function colorsFromDataUrl(dataUrl: string): string[] {
  const match = dataUrl.match(
    /^data:([^;,]+)?(?:;charset=[^;,]+)?(;base64)?,(.*)$/i,
  );
  if (!match) return [];
  const mime = (match[1] ?? "").toLowerCase();
  const base64 = Boolean(match[2]);
  const data = match[3] ?? "";
  if (
    mime.includes("svg") ||
    data.includes("%3Csvg") ||
    data.includes("<svg")
  ) {
    const text = base64
      ? Buffer.from(data, "base64").toString("utf8")
      : decodeURIComponent(data);
    return extractColorsFromSvgText(text);
  }
  if (mime.includes("png") && base64) {
    const color = dominantColorFromPng(Buffer.from(data, "base64"));
    return color ? [color] : [];
  }
  return [];
}

function extractColorsFromSvgText(svg: string): string[] {
  if (!svg || svg.length > 80_000) return [];
  const decoded = decodeSvgText(svg);
  const colors: string[] = [];

  for (const match of decoded.matchAll(
    /\b(?:fill|stroke|stop-color)=["']([^"']+)["']/gi,
  )) {
    const value = match[1]?.trim();
    if (value) colors.push(value);
  }
  // Inline style attributes and <style> blocks inside the SVG.
  for (const match of decoded.matchAll(
    /(?:fill|stroke|stop-color)\s*:\s*([^;}"']+)/gi,
  )) {
    const value = match[1]?.trim();
    if (value) colors.push(value);
  }
  // Bare hex literals (common in SVG <style> class rules).
  for (const match of decoded.matchAll(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g)) {
    colors.push(match[0] ?? "");
  }

  return colors;
}

function decodeSvgText(value: string): string {
  let text = value;
  try {
    if (/%[0-9a-f]{2}/i.test(text)) text = decodeURIComponent(text);
  } catch {
    // keep original
  }
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function isPng(bytes: Buffer): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

/** Best-effort dominant usable color from a simple non-interlaced PNG. */
function dominantColorFromPng(bytes: Buffer): string | null {
  if (!isPng(bytes)) return null;
  try {
    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = -1;
    const idat: Buffer[] = [];

    while (offset + 8 <= bytes.length) {
      const length = bytes.readUInt32BE(offset);
      const type = bytes.toString("ascii", offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + length;
      if (dataEnd + 4 > bytes.length) break;
      const chunk = bytes.subarray(dataStart, dataEnd);
      if (type === "IHDR" && chunk.length >= 13) {
        width = chunk.readUInt32BE(0);
        height = chunk.readUInt32BE(4);
        bitDepth = chunk[8] ?? 0;
        colorType = chunk[9] ?? -1;
        const interlace = chunk[12] ?? 1;
        if (interlace !== 0) return null;
      } else if (type === "IDAT") {
        idat.push(chunk);
      } else if (type === "IEND") {
        break;
      }
      offset = dataEnd + 4;
    }

    if (
      width <= 0 ||
      height <= 0 ||
      width * height > 512 * 512 ||
      bitDepth !== 8 ||
      (colorType !== 2 && colorType !== 6) ||
      idat.length === 0
    ) {
      return null;
    }

    const channels = colorType === 6 ? 4 : 3;
    const rowSize = 1 + width * channels;
    const inflated = inflateSync(Buffer.concat(idat));
    if (inflated.length < rowSize * height) return null;

    const scores = new Map<string, number>();
    const step = Math.max(1, Math.floor(Math.sqrt(width * height) / 24));
    for (let y = 0; y < height; y += step) {
      const row = y * rowSize;
      const filter = inflated[row] ?? 0;
      if (filter !== 0) continue; // keep decoder simple: only unfiltered rows
      for (let x = 0; x < width; x += step) {
        const i = row + 1 + x * channels;
        const r = inflated[i] ?? 0;
        const g = inflated[i + 1] ?? 0;
        const b = inflated[i + 2] ?? 0;
        const a = channels === 4 ? (inflated[i + 3] ?? 255) : 255;
        if (a < 200) continue;
        const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
        if (!isUsableBrandColor(hex)) continue;
        scores.set(hex, (scores.get(hex) ?? 0) + 1 + colorActionScore(hex));
      }
    }

    let best: string | null = null;
    let bestScore = -1;
    for (const [hex, score] of scores) {
      if (score > bestScore) {
        best = hex;
        bestScore = score;
      }
    }
    return best;
  } catch {
    return null;
  }
}

async function fetchHomepage(
  domain: string,
): Promise<{ html: string; baseUrl: URL; pageHexes: string[] }> {
  const url = `https://${domain}/`;
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  // Collect hexes from the full page before truncating HTML for parsing.
  const pageHexes = [
    ...new Set(
      [...text.matchAll(/#([0-9a-fA-F]{6})\b/g)].map(
        (match) => `#${(match[1] ?? "").toLowerCase()}`,
      ),
    ),
  ];
  const html =
    text.length > MAX_HTML_CHARS ? text.slice(0, MAX_HTML_CHARS) : text;
  return { html, baseUrl: new URL(response.url), pageHexes };
}

async function fetchStylesheets(html: string, baseUrl: URL): Promise<string[]> {
  const hrefs: string[] = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0] ?? "";
    const rel = attrValue(tag, "rel")?.toLowerCase() ?? "";
    if (!rel.includes("stylesheet")) continue;
    const href = attrValue(tag, "href");
    if (!href) continue;
    try {
      hrefs.push(new URL(href, baseUrl).href);
    } catch {
      // ignore bad URLs
    }
    if (hrefs.length >= MAX_STYLESHEETS) break;
  }

  const sheets: string[] = [];
  await Promise.all(
    hrefs.map(async (href) => {
      try {
        const response = await fetch(href, {
          method: "GET",
          redirect: "follow",
          headers: {
            Accept: "text/css,*/*;q=0.1",
            "User-Agent": USER_AGENT,
          },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!response.ok) return;
        const text = await response.text();
        sheets.push(
          text.length > MAX_CSS_CHARS ? text.slice(0, MAX_CSS_CHARS) : text,
        );
      } catch {
        // ignore stylesheet failures
      }
    }),
  );
  return sheets;
}

function attrValue(tag: string, name: string): string | null {
  const re = new RegExp(
    `${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  );
  const match = tag.match(re);
  if (!match) return null;
  return (match[1] ?? match[2] ?? match[3] ?? "").trim() || null;
}

function channel(value: string): number | null {
  if (value.endsWith("%")) {
    const pct = Number.parseFloat(value);
    if (!Number.isFinite(pct)) return null;
    return Math.round(Math.min(100, Math.max(0, pct)) * 2.55);
  }
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.min(255, Math.max(0, n)));
}

function alphaChannel(value: string): number {
  if (value.endsWith("%")) {
    const pct = Number.parseFloat(value);
    return Number.isFinite(pct) ? Math.min(1, Math.max(0, pct / 100)) : 0;
  }
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

function toHex(n: number): string {
  return n.toString(16).padStart(2, "0");
}

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const value = hex.trim().match(/^#([0-9a-f]{6})$/i)?.[1];
  if (!value) return null;
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function toHsl(hex: string): { h: number; s: number; l: number } | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: h * 360, s, l };
}

function rgbDistance(left: string, right: string): number | null {
  const a = parseHex(left);
  const b = parseHex(right);
  if (!a || !b) return null;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}
