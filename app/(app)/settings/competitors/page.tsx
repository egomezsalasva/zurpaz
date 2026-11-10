import { Suspense } from "react";
import { SettingsCompetitors } from "@/features/settings/BrandSettings";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand";
import styles from "@/app/page.module.css";

export default function SettingsCompetitorsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CompetitorsSettingsContent />
    </Suspense>
  );
}

async function CompetitorsSettingsContent() {
  try {
    const brand = await readBrand();
    return <SettingsCompetitors brand={brand} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
