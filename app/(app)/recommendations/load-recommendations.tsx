import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { Recommendations } from "@/features/recommendations/Recommendations";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand/brand";
import { hasBrandIdentity } from "@/lib/brand/brand-fields";
import { readPrompts } from "@/lib/prompts/prompts";
import { readOverallBoard } from "@/lib/recommendations/overall-recommendations";
import {
  discoveredSourcesForBrand,
  readDiscoveredSources,
} from "@/lib/recommendations/sources/competitor-source-discovery";
import { readOpportunitySourceStatuses } from "@/lib/recommendations/sources/opportunity-source-statuses";
import { buildRecommendationSnapshot } from "@/lib/recommendations/sources/recommendation-sources";
import { readRuns } from "@/lib/runs/runs";

export function RecommendationsPageShell({
  page,
}: {
  page: "action-plan" | "sources";
}) {
  return (
    <Suspense fallback={<PageLoading />}>
      <RecommendationsContent page={page} />
    </Suspense>
  );
}

async function RecommendationsContent({
  page,
}: {
  page: "action-plan" | "sources";
}) {
  try {
    const [
      prompts,
      runs,
      brand,
      initialBoard,
      discoveredStore,
      initialSourceStatuses,
    ] = await Promise.all([
      readPrompts(),
      readRuns(),
      readBrand(),
      readOverallBoard(),
      readDiscoveredSources(),
      readOpportunitySourceStatuses(),
    ]);
    const snapshot = await buildRecommendationSnapshot({
      prompts,
      runs,
      brand,
    });
    const discoveredSources = discoveredSourcesForBrand(discoveredStore, brand);
    return (
      <Suspense fallback={<PageLoading />}>
        <Recommendations
          page={page}
          snapshot={snapshot}
          initialBoard={initialBoard}
          initialDiscovered={discoveredSources}
          discoveredAt={discoveredStore?.discoveredAt ?? null}
          initialSourceStatuses={initialSourceStatuses}
          hasBrandName={hasBrandIdentity(brand)}
          hasBrandDomain={brand.domains.length > 0}
          hasActivePrompts={prompts.some((prompt) => prompt.active)}
          competitorCount={brand.competitors.length}
        />
      </Suspense>
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
