"use client";

import { Suspense } from "react";
import { Breadcrumb } from "@/app/breadcrumb";
import { useCredits } from "@/app/credits-provider";
import { formatCredit } from "@/lib/cost";
import styles from "./page.module.css";

export function Topbar() {
  const { credits } = useCredits();

  return (
    <div className={styles.topbar}>
      <Suspense fallback={null}>
        <Breadcrumb />
      </Suspense>
      <div className={styles.tokenBar}>
        <span className={styles.tokenCount}>
          {formatCredit(credits.balanceUsd)} credit left
        </span>
        <button type="button" className={styles.buyMoreButton}>
          Get credit
        </button>
      </div>
    </div>
  );
}
