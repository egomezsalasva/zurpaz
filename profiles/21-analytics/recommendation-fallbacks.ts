/**
 * Travel Rule / 21 Analytics–specific fallback copy formerly inlined in
 * lib/overall-recommendations.ts `fallbackPlan` and related prompts.
 * Re-import when restoring that vertical.
 */

export const CATEGORY_PROMPT_HINT =
  "category must be one of: web (third-party sites/citations), docs (docs.21analytics.ch), content (21analytics.co pages), listings (directories/reviews), prompts (prompt-specific visibility).";

export function thinPageAction(url: string): string {
  return `Add clear Travel Rule definitions, FAQs, and structured product facts on ${url} that map to weak visibility prompts.`;
}

export function docsFaqTask(docsHomeUrl: string): {
  title: string;
  why: string;
  action: string;
} {
  return {
    title: `Add AI-readable Travel Rule FAQ on ${docsHomeUrl}`,
    why: "Docs are a primary citation source for compliance questions.",
    action: `Create or expand an FAQ on ${docsHomeUrl} answering jurisdiction, VASP, and Travel Rule solution prompts in concise extractable blocks.`,
  };
}

export const STRENGTHEN_FIRST_PARTY = {
  title: "Strengthen first-party pages for Travel Rule queries",
  action:
    "Update https://21analytics.co and https://docs.21analytics.ch with concise definitions, eligibility, and jurisdiction facts that map to your active prompts.",
} as const;

export function planSiteAuditLine(hasAudits: boolean): string {
  return hasAudits
    ? "Expand thin docs/marketing URLs so models have verifiable Travel Rule facts to quote."
    : "Put clear Travel Rule facts on 21analytics.co and docs.21analytics.ch.";
}

export const DOCS_HOST_MARKER = "docs.21analytics.ch";
export const MARKETING_HOST_MARKER = "21analytics.co";
