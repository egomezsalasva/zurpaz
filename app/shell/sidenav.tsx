"use client";

import { SignOutButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import styles from "./app-chrome.module.css";

const DASHBOARD_CHILDREN = [
  { href: "/dashboard/visibility", label: "Brand Visibility" },
  { href: "/dashboard/competitors", label: "Competitors" },
] as const;

const RECOMMENDATIONS_CHILDREN = [
  { href: "/recommendations/action-plan", label: "Action Plan" },
  { href: "/recommendations/sources", label: "Sources" },
  { href: "/recommendations/events", label: "Events" },
] as const;

const SETTINGS_CHILDREN = [
  { href: "/settings/brand", label: "Brand" },
  { href: "/settings/competitors", label: "Competitors" },
  { href: "/settings/models", label: "Models" },
] as const;

const ACCOUNT_CHILDREN = [
  { href: "/account/organization", label: "Organization" },
  { href: "/account/usage", label: "Usage" },
] as const;

type AccordionId = "dashboard" | "recommendations" | "settings" | "account";

type NavItem = { href: string; label: string };

function sectionFromPath(pathname: string): AccordionId | null {
  if (pathname.startsWith("/dashboard")) return "dashboard";
  if (pathname.startsWith("/recommendations")) return "recommendations";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname.startsWith("/account")) return "account";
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
    setOpenSections(activeSection ? [activeSection] : []);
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
        <NavSection
          id="dashboard"
          label="Dashboard"
          items={DASHBOARD_CHILDREN}
          open={isOpen("dashboard")}
          active={activeSection === "dashboard"}
          pathname={pathname}
          onToggle={() => toggleAccordion("dashboard")}
        />

        <Link
          href="/prompts"
          className={styles.navLeaf}
          aria-current={pathname === "/prompts" ? "page" : undefined}
        >
          Prompts
        </Link>

        <NavSection
          id="recommendations"
          label="Recommendations"
          items={RECOMMENDATIONS_CHILDREN}
          open={isOpen("recommendations")}
          active={activeSection === "recommendations"}
          pathname={pathname}
          onToggle={() => toggleAccordion("recommendations")}
        />

        <NavSection
          id="settings"
          label="Settings"
          items={SETTINGS_CHILDREN}
          open={isOpen("settings")}
          active={activeSection === "settings"}
          pathname={pathname}
          onToggle={() => toggleAccordion("settings")}
        />

        <NavSection
          id="account"
          label="Account"
          items={ACCOUNT_CHILDREN}
          open={isOpen("account")}
          active={activeSection === "account"}
          pathname={pathname}
          onToggle={() => toggleAccordion("account")}
        />
      </nav>

      <div className={styles.navBottom}>
        <SignOutButton>
          <button
            type="button"
            className={`${styles.navLeaf} ${styles.navSignOut}`}
          >
            <SignOutIcon />
            Sign out
          </button>
        </SignOutButton>
      </div>
    </aside>
  );
}

function NavSection({
  id,
  label,
  items,
  open,
  active,
  pathname,
  onToggle,
}: {
  id: AccordionId;
  label: string;
  items: readonly NavItem[];
  open: boolean;
  active: boolean;
  pathname: string;
  onToggle: () => void;
}) {
  const groupRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={groupRef}
      className={styles.navGroup}
      onMouseLeave={() => {
        // Click leaves focus on the parent; :focus-within would keep the
        // flyout open after hover ends. Clear focus when the pointer leaves.
        if (open) return;
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLElement &&
          groupRef.current?.contains(activeEl)
        ) {
          activeEl.blur();
        }
      }}
    >
      <button
        type="button"
        className={styles.navParent}
        aria-expanded={open}
        aria-controls={`nav-${id}`}
        aria-current={active ? "page" : undefined}
        onClick={onToggle}
      >
        <span>{label}</span>
        <span
          className={open ? styles.chevronOpen : styles.chevron}
          aria-hidden
        >
          <NavChevron />
        </span>
      </button>
      {open ? (
        <NavChildren id={`nav-${id}`}>
          {items.map((item) => (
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
      ) : (
        <div className={styles.navFlyout} id={`nav-${id}`}>
          <div className={styles.navFlyoutPanel}>
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles.navFlyoutLink}
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NavChildren({ id, children }: { id?: string; children: ReactNode }) {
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
    <div className={styles.navChildren} ref={listRef} id={id}>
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

function NavChevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M3.5 5.25 7 8.75l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SignOutIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M8.5 2.5h1.75A1.25 1.25 0 0 1 11.5 3.75v6.5A1.25 1.25 0 0 1 10.25 11.5H8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 7H2.5M4.75 4.75 2.5 7l2.25 2.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
