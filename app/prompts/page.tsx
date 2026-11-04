import { Suspense } from "react";
import { PromptList } from "@/features/prompts/prompt-list";
import { readPrompts } from "@/lib/prompts";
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
    const prompts = await readPrompts();
    return <PromptList prompts={prompts} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
