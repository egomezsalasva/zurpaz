"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./page.module.css";

const TRAILS: Record<string, { href?: string; label: string }[]> = {
  "/dashboard/visibility": [
    { href: "/dashboard/visibility", label: "Dashboard" },
    { label: "Brand Visibility" },
  ],
  "/dashboard/competitors": [
    { href: "/dashboard/visibility", label: "Dashboard" },
    { label: "Competitors" },
  ],
  "/prompts": [{ label: "Prompts" }],
  "/recommendations/action-plan": [
    { href: "/recommendations/action-plan", label: "Recommendations" },
    { label: "Action Plan" },
  ],
  "/recommendations/sources": [
    { href: "/recommendations/action-plan", label: "Recommendations" },
    { label: "Sources" },
  ],
  // "/recommendations/prompts": [
  //   { href: "/recommendations/action-plan", label: "Recommendations" },
  //   { label: "Prompts" },
  // ],
  "/settings/brand": [
    { href: "/settings/brand", label: "Settings" },
    { label: "Brand" },
  ],
  "/settings/models": [
    { href: "/settings/brand", label: "Settings" },
    { label: "Models" },
  ],
  "/settings/competitors": [
    { href: "/settings/brand", label: "Settings" },
    { label: "Competitors" },
  ],
  "/settings/integrations": [
    { href: "/settings/brand", label: "Settings" },
    { label: "Integrations" },
  ],
  // "/account/usage": [
  //   { href: "/account/usage", label: "Account" },
  //   { label: "Usage & plan" },
  // ],
  // "/account/organization": [
  //   { href: "/account/usage", label: "Account" },
  //   { label: "Organization" },
  // ],
};

export function Breadcrumb() {
  const pathname = usePathname();
  const crumbs = TRAILS[pathname];
  if (!crumbs || crumbs.length === 0) return null;

  return (
    <nav className={styles.breadcrumb} aria-label="Breadcrumb">
      <ol className={styles.breadcrumbList}>
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li
              key={`${crumb.label}-${index}`}
              className={styles.breadcrumbItem}
            >
              {index > 0 ? (
                <span className={styles.breadcrumbSep} aria-hidden>
                  /
                </span>
              ) : null}
              {last || !crumb.href ? (
                <span
                  className={styles.breadcrumbCurrent}
                  aria-current={last ? "page" : undefined}
                >
                  {crumb.label}
                </span>
              ) : (
                <Link href={crumb.href} className={styles.breadcrumbLink}>
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
