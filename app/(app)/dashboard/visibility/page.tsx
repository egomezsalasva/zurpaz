import { Suspense } from "react";
import { Visibility } from "@/features/dashboard/visibility/Visibility";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";
import { ensureWorkspace } from "@/lib/workspace";
import styles from "@/app/page.module.css";

export const instant = false;

export default function BrandVisibilityPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <VisibilityContent />
    </Suspense>
  );
}

async function VisibilityContent() {
  try {
    const [{ workspace }, prompts, runs, brand] = await Promise.all([
      ensureWorkspace(),
      readPrompts(),
      readRuns(),
      readBrand(),
    ]);
    return (
      <Visibility
        key={workspace.clerkOrgId}
        prompts={prompts}
        initialRuns={runs}
        brand={brand}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
