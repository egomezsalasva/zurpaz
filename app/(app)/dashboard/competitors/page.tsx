import { Suspense } from "react";
import { Competitors } from "@/features/dashboard/competitors/Competitors";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand";
import { brandAliases } from "@/lib/brand-fields";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";
import styles from "@/app/page.module.css";

export default function DashboardCompetitorsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CompetitorsContent />
    </Suspense>
  );
}

async function CompetitorsContent() {
  try {
    const [runs, brand, prompts] = await Promise.all([
      readRuns(),
      readBrand(),
      readPrompts(),
    ]);
    return (
      <Competitors
        runs={runs}
        brandNames={brandAliases(brand)}
        competitorNames={brand.competitors}
        hasActivePrompts={prompts.some((prompt) => prompt.active)}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
