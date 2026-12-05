import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { SettingsCompetitors } from "@/features/settings/BrandSettings";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand/brand";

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
