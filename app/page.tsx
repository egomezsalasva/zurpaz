import { Suspense } from "react";
import { PromptList } from "@/app/prompt-list";
import { Visibility } from "@/app/visibility";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>21 Analytics</h1>
        <p>
          Share of ChatGPT, Perplexity, and Gemini answers that name 21
          Analytics or 21 Travel Rule.
        </p>
      </header>
      <Suspense fallback={<p className={styles.summary}>Loading…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  try {
    const prompts = await readPrompts();
    const runs = await readRuns();
    return (
      <div className={styles.sections}>
        <Visibility prompts={prompts} initialRuns={runs} />
        <section>
          <h2 className={styles.sectionTitle}>Prompts</h2>
          <PromptList prompts={prompts} />
        </section>
      </div>
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
