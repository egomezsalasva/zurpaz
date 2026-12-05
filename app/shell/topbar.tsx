"use client";

import { Suspense, useState } from "react";
import { Breadcrumb } from "@/app/shell/breadcrumb";
import { useCredits } from "@/app/shell/credits-provider";
import { CreditsModal } from "@/features/credits/CreditsModal";
import { formatCredit } from "@/lib/cost";
import styles from "./app-chrome.module.css";

export function Topbar() {
  const { credits } = useCredits();
  const [creditsOpen, setCreditsOpen] = useState(false);

  return (
    <div className={styles.topbar}>
      <Suspense fallback={null}>
        <Breadcrumb />
      </Suspense>
      <div className={styles.tokenBar}>
        <span className={styles.tokenCount}>
          {formatCredit(credits.balanceUsd)} credit left
        </span>
        <button
          type="button"
          className={styles.buyMoreButton}
          onClick={() => setCreditsOpen(true)}
        >
          Get credit
        </button>
      </div>
      {creditsOpen ? (
        <CreditsModal onClose={() => setCreditsOpen(false)} />
      ) : null}
    </div>
  );
}
