"use client";

import { useState } from "react";
import styles from "./page.module.css";

const DASHBOARD_CHILDREN = [
  { id: "visibility", label: "Brand Visibility" },
  { id: "competitors", label: "Competitors" },
] as const;

const SETTINGS_CHILDREN = [
  { id: "brand", label: "Brand" },
  { id: "models", label: "Models" },
  { id: "competitors", label: "Competitors" },
] as const;

type SectionId = "dashboard" | "prompts" | "settings";
type DashboardChildId = (typeof DASHBOARD_CHILDREN)[number]["id"];
type SettingsChildId = (typeof SETTINGS_CHILDREN)[number]["id"];

export function Tabs({
  dashboard,
  competitors,
  prompts,
  settingsBrand,
  settingsModels,
  settingsCompetitors,
}: {
  dashboard: React.ReactNode;
  competitors: React.ReactNode;
  prompts: React.ReactNode;
  settingsBrand: React.ReactNode;
  settingsModels: React.ReactNode;
  settingsCompetitors: React.ReactNode;
}) {
  const [section, setSection] = useState<SectionId>("dashboard");
  const [dashboardChild, setDashboardChild] =
    useState<DashboardChildId>("visibility");
  const [settingsChild, setSettingsChild] = useState<SettingsChildId>("brand");
  const [openSection, setOpenSection] = useState<SectionId | null>("dashboard");

  function openDashboard(child: DashboardChildId = dashboardChild) {
    setSection("dashboard");
    setDashboardChild(child);
    setOpenSection("dashboard");
  }

  function openSettings(child: SettingsChildId = settingsChild) {
    setSection("settings");
    setSettingsChild(child);
    setOpenSection("settings");
  }

  function openPrompts() {
    setSection("prompts");
    setOpenSection(null);
  }

  function toggleAccordion(id: "dashboard" | "settings") {
    if (openSection === id) {
      setOpenSection(null);
      return;
    }
    if (id === "dashboard") openDashboard();
    else openSettings();
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidenav}>
        <div className={styles.brand}>
          <p className={styles.brandName}>21 Analytics</p>
          <p className={styles.brandTag}>
            Share of ChatGPT, Perplexity, and Gemini answers that name 21
            Analytics or 21 Travel Rule.
          </p>
        </div>

        <nav className={styles.nav} aria-label="Main">
          <div className={styles.navGroup}>
            <button
              type="button"
              className={styles.navParent}
              aria-expanded={openSection === "dashboard"}
              aria-current={section === "dashboard" ? "page" : undefined}
              onClick={() => toggleAccordion("dashboard")}
            >
              <span>Dashboard</span>
              <span
                className={
                  openSection === "dashboard"
                    ? styles.chevronOpen
                    : styles.chevron
                }
                aria-hidden
              >
                ▾
              </span>
            </button>
            {openSection === "dashboard" ? (
              <div className={styles.navChildren}>
                {DASHBOARD_CHILDREN.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.navChild}
                    aria-current={
                      section === "dashboard" && dashboardChild === item.id
                        ? "page"
                        : undefined
                    }
                    onClick={() => openDashboard(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className={styles.navLeaf}
            aria-current={section === "prompts" ? "page" : undefined}
            onClick={openPrompts}
          >
            Prompts
          </button>
        </nav>

        <div className={styles.navBottom}>
          <div className={styles.navGroup}>
            <button
              type="button"
              className={styles.navParent}
              aria-expanded={openSection === "settings"}
              aria-current={section === "settings" ? "page" : undefined}
              onClick={() => toggleAccordion("settings")}
            >
              <span>Settings</span>
              <span
                className={
                  openSection === "settings"
                    ? styles.chevronOpen
                    : styles.chevron
                }
                aria-hidden
              >
                ▾
              </span>
            </button>
            {openSection === "settings" ? (
              <div className={styles.navChildren}>
                {SETTINGS_CHILDREN.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.navChild}
                    aria-current={
                      section === "settings" && settingsChild === item.id
                        ? "page"
                        : undefined
                    }
                    onClick={() => openSettings(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <div className={styles.content}>
        <div
          className={styles.panel}
          hidden={!(section === "dashboard" && dashboardChild === "visibility")}
        >
          {dashboard}
        </div>
        <div
          className={styles.panel}
          hidden={
            !(section === "dashboard" && dashboardChild === "competitors")
          }
        >
          {competitors}
        </div>
        <div className={styles.panel} hidden={section !== "prompts"}>
          {prompts}
        </div>
        <div
          className={styles.panel}
          hidden={!(section === "settings" && settingsChild === "brand")}
        >
          {settingsBrand}
        </div>
        <div
          className={styles.panel}
          hidden={!(section === "settings" && settingsChild === "models")}
        >
          {settingsModels}
        </div>
        <div
          className={styles.panel}
          hidden={!(section === "settings" && settingsChild === "competitors")}
        >
          {settingsCompetitors}
        </div>
      </div>
    </div>
  );
}
