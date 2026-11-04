"use client";

import { Breadcrumb } from "@/app/breadcrumb";
import styles from "./page.module.css";

const TOKENS_LEFT = 1280;

export function Topbar() {
  return (
    <div className={styles.topbar}>
      <Breadcrumb />
      <div className={styles.tokenBar}>
        <span className={styles.tokenCount}>{TOKENS_LEFT} tokens left</span>
        <button type="button" className={styles.buyMoreButton}>
          Get Tokens
        </button>
      </div>
    </div>
  );
}
