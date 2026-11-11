import { describe, expect, it } from "vitest";
import {
  extractBrandColorFromHtml,
  extractBrandColorsFromHtml,
  firstDistinctBrandColor,
  isSimilarBrandColor,
  isUsableBrandColor,
  normalizeCssColor,
} from "@/lib/brand-color";

describe("normalizeCssColor", () => {
  it("normalizes hex3 and hex6", () => {
    expect(normalizeCssColor("#0a8")).toBe("#00aa88");
    expect(normalizeCssColor("#2F6FED")).toBe("#2f6fed");
  });

  it("parses rgb and rejects transparent-ish rgba / var()", () => {
    expect(normalizeCssColor("rgb(47, 111, 237)")).toBe("#2f6fed");
    expect(normalizeCssColor("rgba(47, 111, 237, 0.2)")).toBeNull();
    expect(normalizeCssColor("var(--primary)")).toBeNull();
  });
});

describe("isSimilarBrandColor", () => {
  it("treats same-hue shades as similar", () => {
    expect(isSimilarBrandColor("#665efd", "#533afd")).toBe(true);
    expect(isSimilarBrandColor("#b9b9f9", "#665efd")).toBe(true);
  });

  it("treats different hues as distinct", () => {
    expect(isSimilarBrandColor("#ff7a59", "#665efd")).toBe(false);
    expect(isSimilarBrandColor("#ffe01b", "#730394")).toBe(false);
  });

  it("prefers a different hue before same-family shades", () => {
    expect(
      firstDistinctBrandColor(
        ["#533afd", "#665efd", "#ff7a59", "#ffe01b"],
        ["#665efd"],
      ),
    ).toBe("#ff7a59");
  });
});

describe("isUsableBrandColor", () => {
  it("rejects near-black, near-white, and gray", () => {
    expect(isUsableBrandColor("#000000")).toBe(false);
    expect(isUsableBrandColor("#ffffff")).toBe(false);
    expect(isUsableBrandColor("#888888")).toBe(false);
  });

  it("accepts saturated action colors", () => {
    expect(isUsableBrandColor("#ff7a59")).toBe(true);
    expect(isUsableBrandColor("#ffe01b")).toBe(true);
    expect(isUsableBrandColor("#533afd")).toBe(true);
  });
});

describe("extractBrandColorFromHtml", () => {
  it("prefers logo SVG icon fill over CTA and theme-color", () => {
    const html = `
      <html><body>
        <a class="logo" href="/">
          <svg viewBox="0 0 10 10"><path fill="#4a154b" d="M0 0h10v10z"/></svg>
        </a>
        <meta name="theme-color" content="#FF7A59" />
        <style>:root { --cta-background-color: #ffe01b; }</style>
      </body></html>
    `;
    expect(extractBrandColorFromHtml(html)).toBe("#4a154b");
  });

  it("reads logo colors from data-uri SVG img style blocks", () => {
    const svg = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><defs><style>.cls-1{fill:#ff4800;}</style></defs><polygon class="cls-1" points="0 0"/></svg>`;
    const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    const html = `<html><body><img class="global-nav-logo" alt="HubSpot" src="${dataUrl}" /></body></html>`;
    expect(extractBrandColorFromHtml(html)).toBe("#ff4800");
  });

  it("decodes URL-encoded SVG fills", () => {
    const html = `
      <html><body>
        <svg><path fill="%23FF7A59" d="M0 0h10v10z"/></svg>
      </body></html>
    `;
    expect(extractBrandColorFromHtml(html)).toBe("#ff7a59");
  });

  it("prefers favicon priority colors over page CTA", () => {
    const html = `
      <html><body>
        <style>:root { --cta-background-color: #ffe01b; }</style>
      </body></html>
    `;
    expect(
      extractBrandColorFromHtml(html, [], [], {
        includeHexFallback: false,
        priorityColors: ["#635bff"],
      }),
    ).toBe("#635bff");
  });

  it("falls back to CTA when logo SVG is black/white", () => {
    const html = `
      <html><body>
        <a class="logo"><svg><path fill="#000000" d="M0 0h10v10z"/></svg></a>
        <style>:root { --cta-background-color: #ffe01b; }</style>
      </body></html>
    `;
    expect(extractBrandColorFromHtml(html)).toBe("#ffe01b");
  });

  it("prefers theme-color when it is a real CTA/brand color", () => {
    const html = `
      <html><head>
        <meta name="theme-color" content="#FF7A59" />
        <style>:root { --accent-gradient-color-stop-1: #bdb4ff; }</style>
      </head></html>
    `;
    expect(extractBrandColorFromHtml(html)).toBe("#ff7a59");
  });

  it("uses strong CTA vars from stylesheets", () => {
    const html = `<html></html>`;
    const css = `
      :root {
        --hds-color-core-brand-200: #b9b9f9;
        --hds-color-core-brand-500: #665efd;
        --cta-background-color: #ffe01b;
      }
    `;
    expect(extractBrandColorFromHtml(html, [css])).toBe("#ffe01b");
  });

  it("falls back to brand-500 when no theme-color/cta", () => {
    const html = `<html></html>`;
    const css = `
      :root {
        --hds-color-core-brand-200: #b9b9f9;
        --hds-color-core-brand-500: #665efd;
      }
    `;
    expect(extractBrandColorFromHtml(html, [css])).toBe("#665efd");
  });

  it("returns multiple usable candidates in priority order", () => {
    const html = `
      <html><head>
        <meta name="theme-color" content="#FF7A59" />
      </head></html>
    `;
    const css = `
      :root {
        --cta-background-color: #ffe01b;
        --hds-color-core-brand-500: #665efd;
      }
    `;
    // CTA vars before theme-color; brand-500 after.
    expect(extractBrandColorsFromHtml(html, [css])).toEqual([
      "#ffe01b",
      "#ff7a59",
      "#665efd",
    ]);
  });

  it("returns null when nothing usable", () => {
    const html = `
      <html><head>
        <meta name="theme-color" content="#000000" />
      </head></html>
    `;
    expect(extractBrandColorFromHtml(html)).toBeNull();
  });

  it("falls back to saturated hex literals in CSS", () => {
    const html = `<html></html>`;
    const css = `
      .hero { color: #111111; }
      .link { color: #0070f3; }
      .warn { color: #ef4444; }
    `;
    expect(extractBrandColorsFromHtml(html, [css])[0]).toBe("#0070f3");
    expect(extractBrandColorsFromHtml(html, [css])).toContain("#ef4444");
  });
});
