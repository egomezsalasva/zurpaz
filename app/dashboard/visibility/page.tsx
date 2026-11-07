import { Suspense } from "react";
import { Visibility } from "@/features/dashboard/visibility/Visibility";
import { readBrand } from "@/lib/brand";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";
import styles from "@/app/page.module.css";

export default function BrandVisibilityPage() {
  return (
    <Suspense fallback={<p className={styles.summary}>Loading…</p>}>
      <VisibilityContent />
    </Suspense>
  );
}

async function VisibilityContent() {
  try {
    const [prompts, runs, brand] = await Promise.all([
      readPrompts(),
      readRuns(),
      readBrand(),
    ]);
    return <Visibility prompts={prompts} initialRuns={runs} brand={brand} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
