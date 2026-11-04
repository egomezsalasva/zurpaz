import { Suspense } from "react";
import { PromptList } from "@/features/prompts/prompt-list";
import { readBrand } from "@/lib/brand";
import { readPrompts } from "@/lib/prompts";
import { readTodaysSuggestion } from "@/lib/suggested-prompt";
import styles from "@/app/page.module.css";

export default function PromptsPage() {
  return (
    <Suspense fallback={<p className={styles.summary}>Loading…</p>}>
      <PromptsContent />
    </Suspense>
  );
}

async function PromptsContent() {
  try {
    const [prompts, brand] = await Promise.all([readPrompts(), readBrand()]);
    const suggestion = await readTodaysSuggestion({ brand, prompts });
    return <PromptList prompts={prompts} suggestion={suggestion} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
