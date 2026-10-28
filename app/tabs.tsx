"use client";

import { useState } from "react";
import styles from "./page.module.css";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "prompts", label: "Prompts" },
  { id: "settings", label: "Settings" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function Tabs({
  dashboard,
  prompts,
  settings,
}: {
  dashboard: React.ReactNode;
  prompts: React.ReactNode;
  settings: React.ReactNode;
}) {
  const [tab, setTab] = useState<TabId>("dashboard");
  const panels = { dashboard, prompts, settings };

  return (
    <div className={styles.tabs}>
      <div className={styles.tabList} role="tablist">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={
              item.id === "settings"
                ? `${styles.tab} ${styles.tabFar}`
                : styles.tab
            }
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {TABS.map((item) => (
        <div
          key={item.id}
          className={styles.tabPanel}
          role="tabpanel"
          hidden={tab !== item.id}
        >
          {panels[item.id]}
        </div>
      ))}
    </div>
  );
}
