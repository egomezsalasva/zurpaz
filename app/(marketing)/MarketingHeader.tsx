import { Suspense } from "react";
import Link from "next/link";
import { ZurpazWordmark } from "@/features/shared/icons/ZurpazWordmark";
import { HeaderActions } from "./header-actions";
import styles from "./marketing.module.css";

export function MarketingHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.headerBrand} aria-label="Zurpaz">
          <ZurpazWordmark className={styles.headerWordmark} />
        </Link>
        <div className={styles.headerActions}>
          <Suspense fallback={<HeaderActionsFallback />}>
            <HeaderActions />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

function HeaderActionsFallback() {
  return (
    <>
      <span className={styles.headerCtaSecondarySkeleton} aria-hidden>
        Request Access
      </span>
      <span className={styles.headerCtaSkeleton} aria-hidden>
        Start
      </span>
    </>
  );
}
