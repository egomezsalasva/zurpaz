import { type BrandSettings } from "@/lib/brand/brand-fields";
import type {
  TaskCategory,
  TaskPriority,
} from "@/lib/recommendations/overall/fields";
import {
  materialEngineFocus,
  normalizeTitle,
} from "@/lib/recommendations/overall/llm";
import {
  isMaterialCompetitorGap,
  isMaterialVisibilityGap,
  type OpportunitySource,
  type RecommendationSnapshot,
} from "@/lib/recommendations/sources/recommendation-sources";
import { engineLabel } from "@/lib/runs/run-fields";
import type { SiteAudit } from "@/lib/site-audit";
import { formatShare } from "@/lib/visibility/visibility";

type DraftTask = {
  title: string;
  why: string;
  action: string;
  priority: TaskPriority;
  category: TaskCategory;
};

export function fallbackPlan(
  snapshot: RecommendationSnapshot,
  sources: OpportunitySource[],
  avoidTitles: string[],
  siteAudits: SiteAudit[],
): { summary: string; plan: string; tasks: DraftTask[] } {
  const avoid = new Set(avoidTitles.map(normalizeTitle));
  const visibility = formatShare(snapshot.overall);
  const weakest = snapshot.weakestEngine;
  const focus = materialEngineFocus(weakest);
  const materialWeakest = focus !== null;
  const weakestLabel = weakest ? engineLabel(weakest.engine) : null;
  const rival = weakest?.bestCompetitor ?? null;
  const engineHosts = materialWeakest
    ? weakest!.opportunitySources.slice(0, 3).map((row) => row.host)
    : [];
  const topHosts =
    engineHosts.length > 0
      ? engineHosts
      : sources.slice(0, 3).map((row) => row.host);
  const weak =
    (materialWeakest ? weakest!.weakPrompts[0] : null) ??
    snapshot.weakPrompts[0];
  const drafts: DraftTask[] = [];
  if (topHosts.length > 0) {
    drafts.push({
      title: `Pursue presence on ${topHosts[0]}`,
      why:
        focus === "competitor" && weakestLabel && rival
          ? `On ${weakestLabel}, ${rival} leads at ${weakest!.bestCompetitorShare} vs brand ${weakest!.share} (${weakest!.competitorGapPp}pp); this host already shows up in those answers without your brand.`
          : focus === "visibility" && weakestLabel
            ? `Competitors already appear in ${weakestLabel} answers that cite this source, while your brand does not (${weakestLabel} visibility is ${weakest!.share}, ${weakest!.gapVsBestPp}pp behind ${engineLabel(weakest!.bestEngine)}).`
            : "Competitors already appear in AI answers that cite this source, while your brand does not.",
      action: `Audit how competitors are represented on ${topHosts.join(", ")}, then pitch or publish content that earns equivalent citations${
        weakestLabel ? ` — especially for ${weakestLabel}` : ""
      }.`,
      priority: "high",
      category: "web",
    });
  }
  if (weak) {
    drafts.push({
      title:
        materialWeakest && weakestLabel
          ? `Lift ${weakestLabel} coverage for “${weak.text.slice(0, 80)}${weak.text.length > 80 ? "…" : ""}”`
          : `Improve coverage for “${weak.text.slice(0, 80)}${weak.text.length > 80 ? "…" : ""}”`,
      why:
        focus === "competitor" && weakestLabel && rival
          ? `On ${weakestLabel}, brand lags ${rival} (${weakest!.competitorGapPp}pp); this prompt’s brand rate is ${weak.share}.`
          : focus === "visibility" && weakestLabel
            ? `${weakestLabel} mention rate on this prompt is ${weak.share}; ${weakestLabel} overall is ${weakest!.share} vs ${engineLabel(weakest!.bestEngine)} ${weakest!.bestShare}.`
            : `Brand mention rate on this prompt is ${weak.share}.`,
      action:
        materialWeakest && weakestLabel
          ? `Publish a clear, quotable answer page aligned to this prompt’s wording so ${weakestLabel} can extract brand facts${
              rival ? ` against ${rival}` : ""
            }, and ensure competitor comparison details are easy to cite.`
          : "Publish a clear, quotable answer page aligned to this prompt’s wording and ensure competitor comparison facts are easy to extract.",
      priority: "high",
      category: "prompts",
    });
  }
  for (const audit of siteAudits) {
    if (audit.agentsMissingAllow.length > 0) {
      const agents = audit.agentsMissingAllow.slice(0, 6).join(", ");
      drafts.push({
        title: `Allow AI crawlers in robots.txt on ${audit.root}`,
        why: `robots.txt has no explicit Allow for ${agents}, so answer-engine crawlers may treat the brand site as inactive.`,
        action: `Edit ${audit.root.replace(/\/$/, "")}/robots.txt and add User-agent blocks with Allow: / for ${agents}${
          audit.agentsMissingAllow.length > 6
            ? ` (and ${audit.agentsMissingAllow.length - 6} more)`
            : ""
        }. Do not ask a host or CDN for access — publish the Allow rules yourself.`,
        priority: "high",
        category: "web",
      });
    }
    if (audit.missingPrioritySchemas.length > 0) {
      const schemas = audit.missingPrioritySchemas.join(", ");
      drafts.push({
        title: `Add ${schemas} JSON-LD on ${audit.root}`,
        why: `First-party pages are missing priority structured data (${schemas}), so engines have fewer machine-readable brand facts to cite.`,
        action: `Add JSON-LD <script type="application/ld+json"> blocks for ${schemas} on ${audit.root} (and docs FAQ pages when FAQPage is listed), matching visible page content.`,
        priority: "high",
        category: "web",
      });
    }
    const thin = audit.pages
      .filter((page) => page.wordCount > 0 && page.wordCount < 250)
      .slice(0, 2);
    for (const page of thin) {
      drafts.push({
        title: `Expand quotable content on ${page.url}`,
        why: `This first-party page is thin (~${page.wordCount} words), so answer engines have little to cite.`,
        action: `Add clear definitions, FAQs, and structured product facts on ${page.url} that map to weak visibility prompts.`,
        priority: "high",
        category: page.url.includes("docs.") ? "docs" : "content",
      });
    }
    const looksLikeDocs =
      audit.root.includes("docs.") || audit.root.includes("/docs");
    if (looksLikeDocs && audit.pages[0]) {
      const docsHome = audit.pages[0];
      drafts.push({
        title: `Add AI-readable FAQ on ${docsHome.url}`,
        why: "Docs are a primary citation source for product and category questions.",
        action: `Create or expand an FAQ on ${docsHome.url} answering common prompts in concise extractable blocks.`,
        priority: "high",
        category: "docs",
      });
    } else if (audit.pages[0]) {
      const marketing = audit.pages[0];
      drafts.push({
        title: `Publish competitor comparison content on ${marketing.url}`,
        why: "Marketing pages rarely give answer engines comparison tables they can quote.",
        action: `Add an alternatives/comparison section on ${audit.root} covering ${
          snapshot.entityShares
            .slice(1, 4)
            .map((row) => row.name)
            .join(", ") || "key competitors"
        } with factual diffs.`,
        priority: "medium",
        category: "content",
      });
    }
  }
  drafts.push({
    title: "Publish a comparison page against top competitors",
    why: "Answer engines often cite comparison and alternatives content when ranking vendors.",
    action: `Create an honest comparison covering ${
      snapshot.entityShares
        .slice(1, 4)
        .map((row) => row.name)
        .join(", ") || "key competitors"
    } with structured facts and citations.`,
    priority: "medium",
    category: "content",
  });
  const firstPartyRoots = siteAudits.map((audit) => audit.root);
  drafts.push({
    title: "Strengthen first-party pages for active prompts",
    why: `Overall visibility is ${visibility}; first-party pages that match prompt language are easier for engines to quote.`,
    action:
      firstPartyRoots.length > 0
        ? `Update ${firstPartyRoots.join(" and ")} with concise, extractable facts that map to your active prompts.`
        : "Add brand domains in Settings, then publish concise, extractable facts on first-party pages that map to your active prompts.",
    priority: "medium",
    category: "content",
  });
  drafts.push({
    title: "Expand authoritative listings and reviews",
    why: "Independent listings show up as citations when models recommend vendors.",
    action:
      "Identify directories and review sites already cited in your sample answers and submit accurate brand profiles.",
    priority: "low",
    category: "listings",
  });
  const tasks = drafts
    .filter((task) => !avoid.has(normalizeTitle(task.title)))
    .slice(0, 10);
  const summary =
    focus === "competitor" && weakestLabel && rival
      ? `Visibility ${visibility} across ${snapshot.okCount} answers — on ${weakestLabel}, brand ${weakest!.share} trails ${rival} ${weakest!.bestCompetitorShare} (${weakest!.competitorGapPp}pp); close that competitive gap first.`
      : focus === "visibility" && weakestLabel
        ? `Visibility ${visibility} across ${snapshot.okCount} answers — ${weakestLabel} lags at ${weakest!.share} (${weakest!.gapVsBestPp}pp behind ${engineLabel(weakest!.bestEngine)}); close that engine’s citation and prompt gaps.`
        : `Visibility ${visibility} across ${snapshot.okCount} answers — close citation gaps and lift weak prompts.`;
  const competitorLeaders = snapshot.entityShares
    .slice(1, 4)
    .map((row) => row.name)
    .join(", ");
  const plan = [
    `Visibility is ${visibility} across ${snapshot.okCount} answers${
      focus === "competitor" && weakestLabel && rival
        ? `; on ${weakestLabel}, ${rival} leads ${weakest!.bestCompetitorShare} vs brand ${weakest!.share} (${weakest!.competitorGapPp}pp)`
        : focus === "visibility" && weakestLabel
          ? `; ${weakestLabel} is the visibility-weak engine at ${weakest!.share} (${weakest!.gapVsBestPp}pp behind ${engineLabel(weakest!.bestEngine)} ${weakest!.bestShare})`
          : weak
            ? `; weakest coverage is “${weak.text.slice(0, 90)}${weak.text.length > 90 ? "…" : ""}” (${weak.share})`
            : ""
    }. Competitors win citations more often than the brand, so the bet is closing gaps engines already use — not broad SEO.`,
    [
      focus === "competitor" && weakestLabel && rival
        ? `Prioritize beating ${rival} on ${weakestLabel} via that engine’s weak prompts and citation hosts${
            topHosts.length > 0 ? ` (${topHosts.join(", ")})` : ""
          }.`
        : focus === "visibility" && weakestLabel
          ? `Prioritize lifting ${weakestLabel} visibility via its weak prompts and citation hosts${
              topHosts.length > 0 ? ` (${topHosts.join(", ")})` : ""
            }.`
          : topHosts.length > 0
            ? `Prioritize presence on ${topHosts.join(", ")} because competitors appear there and the brand does not.`
            : "Prioritize answer-ready first-party pages until discovery fills the citation map.",
      siteAudits.length > 0
        ? "Expand thin docs/marketing URLs so models have verifiable product facts to quote."
        : "Add brand domains and publish clear product facts on first-party pages that map to your active prompts.",
      competitorLeaders
        ? `Then ship comparison and listings coverage against ${competitorLeaders}, which already show up in answers.`
        : "Then ship comparison and listings coverage on sources already cited in answers.",
    ].join(" "),
  ].join("\n\n");
  return {
    summary,
    plan,
    tasks:
      tasks.length > 0
        ? tasks
        : [
            {
              title: `Refresh AEO coverage for sample ${snapshot.sampleId.slice(0, 8)}`,
              why: "Existing tasks are already archived or open; add a fresh sample-specific follow-up.",
              action:
                "Review the latest opportunity sources and pick one new domain or weak prompt not covered by archived work.",
              priority: "medium",
              category: "web",
            },
          ],
  };
}
