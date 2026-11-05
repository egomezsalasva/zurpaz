"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import styles from "./page.module.css";

const DASHBOARD_CHILDREN = [
  { href: "/dashboard/visibility", label: "Brand Visibility" },
  { href: "/dashboard/competitors", label: "Competitors" },
] as const;

const RECOMMENDATIONS_CHILDREN = [
  {
    href: "/recommendations/overall?tab=plan",
    label: "Action Plan",
    match: "plan" as const,
  },
  // { href: "/recommendations/prompts", label: "Prompts" },
  {
    href: "/recommendations/overall?tab=sources",
    label: "Opportunity Sources",
    match: "sources" as const,
  },
] as const;

const SETTINGS_CHILDREN = [
  { href: "/settings/brand", label: "Brand" },
  { href: "/settings/models", label: "Models" },
  { href: "/settings/competitors", label: "Competitors" },
] as const;

type AccordionId = "dashboard" | "recommendations" | "settings";

function sectionFromPath(pathname: string): AccordionId | null {
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/recommendations")) return "recommendations";
  if (pathname.startsWith("/settings")) return "settings";
  return null;
}

function recommendationsTabActive(
  pathname: string,
  searchParams: { get: (key: string) => string | null },
  match: "plan" | "sources",
): boolean {
  if (pathname !== "/recommendations/overall") return false;
  const tab = searchParams.get("tab");
  if (match === "sources") return tab === "sources";
  return tab !== "sources";
}

export function Sidenav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeSection = sectionFromPath(pathname);
  const [openSections, setOpenSections] = useState<AccordionId[]>(() =>
    activeSection ? [activeSection] : [],
  );

  useEffect(() => {
    if (!activeSection) return;
    setOpenSections((current) =>
      current.includes(activeSection) ? current : [...current, activeSection],
    );
  }, [activeSection]);

  function toggleAccordion(id: AccordionId) {
    setOpenSections((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function isOpen(id: AccordionId) {
    return openSections.includes(id);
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
            aria-expanded={isOpen("dashboard")}
            aria-current={activeSection === "dashboard" ? "page" : undefined}
            onClick={() => toggleAccordion("dashboard")}
          >
            <span>Dashboard</span>
            <span
              className={
                isOpen("dashboard") ? styles.chevronOpen : styles.chevron
              }
              aria-hidden
            >
              ▾
            </span>
          </button>
          {isOpen("dashboard") ? (
            <NavChildren>
              {DASHBOARD_CHILDREN.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={styles.navChild}
                  aria-current={pathname === item.href ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </NavChildren>
          ) : null}
        </div>

        <Link
          href="/prompts"
          className={styles.navLeaf}
          aria-current={pathname === "/prompts" ? "page" : undefined}
        >
          Prompts
        </Link>

        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navParent}
            aria-expanded={isOpen("recommendations")}
            aria-current={
              activeSection === "recommendations" ? "page" : undefined
            }
            onClick={() => toggleAccordion("recommendations")}
          >
            <span>Recommendations</span>
            <span
              className={
                isOpen("recommendations") ? styles.chevronOpen : styles.chevron
              }
              aria-hidden
            >
              ▾
            </span>
          </button>
          {isOpen("recommendations") ? (
            <NavChildren>
              {RECOMMENDATIONS_CHILDREN.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={styles.navChild}
                  aria-current={
                    recommendationsTabActive(pathname, searchParams, item.match)
                      ? "page"
                      : undefined
                  }
                >
                  {item.label}
                </Link>
              ))}
            </NavChildren>
          ) : null}
        </div>

        <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navParent}
            aria-expanded={isOpen("settings")}
            aria-current={activeSection === "settings" ? "page" : undefined}
            onClick={() => toggleAccordion("settings")}
          >
            <span>Settings</span>
            <span
              className={
                isOpen("settings") ? styles.chevronOpen : styles.chevron
              }
              aria-hidden
            >
              ▾
            </span>
          </button>
          {isOpen("settings") ? (
            <NavChildren>
              {SETTINGS_CHILDREN.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={styles.navChild}
                  aria-current={pathname === item.href ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </NavChildren>
          ) : null}
        </div>
      </nav>
    </aside>
  );
}

function NavChildren({ children }: { children: ReactNode }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{
    top: number;
    height: number;
  } | null>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const root = list;

    function update() {
      const active = root.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) {
        setIndicator(null);
        return;
      }
      setIndicator({
        top: active.offsetTop - 2,
        height: active.offsetHeight + 4,
      });
    }

    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  }, [pathname, searchKey, children]);

  return (
    <div className={styles.navChildren} ref={listRef}>
      <span
        className={
          indicator
            ? `${styles.navIndicator} ${styles.navIndicatorVisible}`
            : styles.navIndicator
        }
        style={
          indicator
            ? { top: indicator.top, height: indicator.height }
            : undefined
        }
        aria-hidden
      />
      {children}
    </div>
  );
}
