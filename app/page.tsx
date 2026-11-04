import { Suspense } from "react";
import {
  SettingsBrand,
  SettingsCompetitors,
  SettingsModels,
} from "@/app/brand-settings";
import { Competitors } from "@/app/competitors";
import { PromptList } from "@/app/prompt-list";
import { Tabs } from "@/app/tabs";
import { Visibility } from "@/app/visibility";
import { readBrand } from "@/lib/brand";
import { readPrompts } from "@/lib/prompts";
import { readRuns } from "@/lib/runs";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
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
    const brand = await readBrand();
    return (
      <Tabs
        dashboard={
          <Visibility prompts={prompts} initialRuns={runs} brand={brand} />
        }
        competitors={<Competitors runs={runs} names={brand.competitors} />}
        prompts={<PromptList prompts={prompts} />}
        settingsBrand={<SettingsBrand brand={brand} />}
        settingsModels={<SettingsModels />}
        settingsCompetitors={<SettingsCompetitors brand={brand} />}
      />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load the page.";
    return <p className={styles.error}>{message}</p>;
  }
}
