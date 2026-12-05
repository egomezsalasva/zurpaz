import { Suspense } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { Prompts } from "@/features/prompts/Prompts";
import { PageLoading } from "@/features/shared/PageLoading";
import { readBrand } from "@/lib/brand/brand";
import { readPrompts } from "@/lib/prompts/prompts";
import { readTodaysSuggestion } from "@/lib/prompts/suggested-prompt";

export const instant = false;

export default function PromptsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PromptsContent />
    </Suspense>
  );
}

async function PromptsContent() {
  try {
    const [prompts, brand] = await Promise.all([readPrompts(), readBrand()]);
    const suggestion = await readTodaysSuggestion({ brand, prompts });
    return <Prompts prompts={prompts} suggestion={suggestion} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
