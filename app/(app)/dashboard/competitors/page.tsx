import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { Competitors } from "@/features/dashboard/competitors/Competitors";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand/brand";
import { readPrompts } from "@/lib/prompts/prompts";
import { readRuns } from "@/lib/runs/runs";

export const instant = false;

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
        brand={brand}
        hasActivePrompts={prompts.some((prompt) => prompt.active)}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
