"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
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
  "/recommendations/overall": [
    { href: "/recommendations/overall?tab=plan", label: "Recommendations" },
    { label: "Action Plan" },
  ],
  "/recommendations/overall?tab=sources": [
    { href: "/recommendations/overall?tab=plan", label: "Recommendations" },
    { label: "Opportunity Sources" },
  ],
  // "/recommendations/prompts": [
  //   { href: "/recommendations/overall", label: "Recommendations" },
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
};

export function Breadcrumb() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const trailKey =
    pathname === "/recommendations/overall" &&
    searchParams.get("tab") === "sources"
      ? "/recommendations/overall?tab=sources"
      : pathname;
  const crumbs = TRAILS[trailKey];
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
