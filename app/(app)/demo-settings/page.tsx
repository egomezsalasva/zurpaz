import { notFound } from "next/navigation";
import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { DemoSettings } from "@/features/demo/DemoSettings";
import { PageLoading } from "@/features/shared/PageLoading";
import { isDemoOrg } from "@/lib/demo/demo";
import { listDemoDatasets, resolveDemoDatasetId } from "@/lib/demo/demo-seed";
import { withWorkspace } from "@/lib/workspace/workspace";

export default function DemoSettingsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DemoSettingsContent />
    </Suspense>
  );
}

async function DemoSettingsContent() {
  let data: {
    datasets: ReturnType<typeof listDemoDatasets>;
    currentDatasetId: string | null;
  } | null = null;
  let loadError: string | null = null;

  try {
    data = await withWorkspace(async ({ workspace }) => {
      if (!isDemoOrg(workspace.clerkOrgId)) {
        return null;
      }

      const datasets = listDemoDatasets();
      const currentDatasetId = resolveDemoDatasetId(
        workspace.brand?.companyName ?? workspace.name ?? "",
      );

      return { datasets, currentDatasetId };
    });
  } catch (error) {
    loadError =
      error instanceof Error ? error.message : "Could not load the page.";
  }

  if (loadError) {
    return <p className={styles.error}>{loadError}</p>;
  }
  if (!data) notFound();

  return (
    <DemoSettings
      datasets={data.datasets}
      currentDatasetId={data.currentDatasetId}
    />
  );
}
