"use client";

import { SignOutButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  { href: "/recommendations/action-plan", label: "Action Plan" },
  // { href: "/recommendations/prompts", label: "Prompts" },
  { href: "/recommendations/sources", label: "Sources" },
] as const;

const SETTINGS_CHILDREN = [
  { href: "/settings/brand", label: "Brand" },
  { href: "/settings/models", label: "Models" },
  { href: "/settings/competitors", label: "Competitors" },
  { href: "/settings/integrations", label: "Integrations" },
] as const;

// const ACCOUNT_CHILDREN = [
//   { href: "/account/usage", label: "Usage & plan" },
//   { href: "/account/organization", label: "Organization" },
// ] as const;

type AccordionId = "dashboard" | "recommendations" | "settings"; // | "account";

function sectionFromPath(pathname: string): AccordionId | null {
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/recommendations")) return "recommendations";
  if (pathname.startsWith("/settings")) return "settings";
  // if (pathname.startsWith("/account")) return "account";
  return null;
}

export function Sidenav({ companyName }: { companyName: string }) {
  const pathname = usePathname();
  const activeSection = sectionFromPath(pathname);
  const [openSections, setOpenSections] = useState<AccordionId[]>(() =>
    activeSection ? [activeSection] : [],
  );
  const label = companyName.trim() || "Zurpaz";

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
        <p className={styles.brandName}>{label}</p>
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
                  aria-current={pathname === item.href ? "page" : undefined}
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

        {/* <div className={styles.navGroup}>
          <button
            type="button"
            className={styles.navParent}
            aria-expanded={isOpen("account")}
            aria-current={activeSection === "account" ? "page" : undefined}
            onClick={() => toggleAccordion("account")}
          >
            <span>Account</span>
            <span
              className={
                isOpen("account") ? styles.chevronOpen : styles.chevron
              }
              aria-hidden
            >
              ▾
            </span>
          </button>
          {isOpen("account") ? (
            <NavChildren>
              {ACCOUNT_CHILDREN.map((item) => (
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
        </div> */}
      </nav>

      <div className={styles.navBottom}>
        <SignOutButton>
          <button type="button" className={styles.navLeaf}>
            Sign out
          </button>
        </SignOutButton>
      </div>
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
  }, [pathname, children]);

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
