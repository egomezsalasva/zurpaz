"use client";

import { useState } from "react";
import styles from "./page.module.css";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "prompts", label: "Prompts" },
  { id: "settings", label: "Settings" },
] as const;

const DASHBOARD_TABS = [
  { id: "visibility", label: "Brand Visibility" },
  { id: "competitors", label: "Competitors" },
] as const;

type TabId = (typeof TABS)[number]["id"];
type DashboardTabId = (typeof DASHBOARD_TABS)[number]["id"];

export function Tabs({
  dashboard,
  competitors,
  prompts,
  settings,
}: {
  dashboard: React.ReactNode;
  competitors: React.ReactNode;
  prompts: React.ReactNode;
  settings: React.ReactNode;
}) {
  const [tab, setTab] = useState<TabId>("dashboard");
  const [dashboardTab, setDashboardTab] =
    useState<DashboardTabId>("visibility");
  const panels = { prompts, settings };

  return (
    <div className={styles.tabs}>
      <div className={styles.tabList} role="tablist" aria-label="Main">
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
      <div
        className={styles.tabPanel}
        role="tabpanel"
        hidden={tab !== "dashboard"}
      >
        <div
          className={`${styles.tabList} ${styles.subTabList}`}
          role="tablist"
          aria-label="Dashboard"
        >
          {DASHBOARD_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.tab}
              role="tab"
              aria-selected={dashboardTab === item.id}
              onClick={() => setDashboardTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          className={styles.subTabPanel}
          hidden={dashboardTab !== "visibility"}
        >
          {dashboard}
        </div>
        <div
          className={styles.subTabPanel}
          hidden={dashboardTab !== "competitors"}
        >
          {competitors}
        </div>
      </div>
      {TABS.filter((item) => item.id !== "dashboard").map((item) => (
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
