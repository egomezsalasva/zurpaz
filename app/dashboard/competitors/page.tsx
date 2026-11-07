import { Suspense } from "react";
import { Competitors } from "@/features/dashboard/competitors/Competitors";
import { readBrand } from "@/lib/brand";
import { readRuns } from "@/lib/runs";
import styles from "@/app/page.module.css";

export default function DashboardCompetitorsPage() {
  return (
    <Suspense fallback={<p className={styles.summary}>Loading…</p>}>
      <CompetitorsContent />
    </Suspense>
  );
}

async function CompetitorsContent() {
  try {
    const [runs, brand] = await Promise.all([readRuns(), readBrand()]);
    return (
      <Competitors
        runs={runs}
        brandNames={brand.names}
        competitorNames={brand.competitors}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
