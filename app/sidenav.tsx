"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./page.module.css";

const DASHBOARD_CHILDREN = [
  { href: "/dashboard/visibility", label: "Brand Visibility" },
  { href: "/dashboard/competitors", label: "Competitors" },
] as const;

const SETTINGS_CHILDREN = [
  { href: "/settings/brand", label: "Brand" },
  { href: "/settings/models", label: "Models" },
  { href: "/settings/competitors", label: "Competitors" },
] as const;

type AccordionId = "dashboard" | "settings";

function sectionFromPath(pathname: string): AccordionId | null {
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/settings")) return "settings";
  return null;
}

export function Sidenav() {
  const pathname = usePathname();
  const activeSection = sectionFromPath(pathname);
  const [manualOpen, setManualOpen] = useState<AccordionId | null | undefined>(
    undefined,
  );
  const openSection = manualOpen === undefined ? activeSection : manualOpen;

  useEffect(() => {
    setManualOpen(undefined);
  }, [pathname]);

  function toggleAccordion(id: AccordionId) {
    setManualOpen((current) => {
      const resolved = current === undefined ? activeSection : current;
      return resolved === id ? null : id;
    });
  }

  return (
    <aside className={styles.sidenav}>
      <div className={styles.brand}>
        <p className={styles.brandName}>21 Analytics</p>
      </div>

      <nav className={styles.nav} aria-label="Main">
        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navParent}
            aria-expanded={openSection === "dashboard"}
            aria-current={activeSection === "dashboard" ? "page" : undefined}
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
                <Link
                  key={item.href}
                  href={item.href}
                  className={styles.navChild}
                  aria-current={pathname === item.href ? "page" : undefined}
                  onClick={() => setManualOpen("dashboard")}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        <Link
          href="/prompts"
          className={styles.navLeaf}
          aria-current={pathname === "/prompts" ? "page" : undefined}
          onClick={() => setManualOpen(null)}
        >
          Prompts
        </Link>
      </nav>

      <div className={styles.navBottom}>
        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navParent}
            aria-expanded={openSection === "settings"}
            aria-current={activeSection === "settings" ? "page" : undefined}
            onClick={() => toggleAccordion("settings")}
          >
            <span>Settings</span>
            <span
              className={
                openSection === "settings" ? styles.chevronOpen : styles.chevron
              }
              aria-hidden
            >
              ▾
            </span>
          </button>
          {openSection === "settings" ? (
            <div className={styles.navChildren}>
              {SETTINGS_CHILDREN.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={styles.navChild}
                  aria-current={pathname === item.href ? "page" : undefined}
                  onClick={() => setManualOpen("settings")}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
