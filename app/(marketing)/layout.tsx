import type { ReactNode } from "react";
import styles from "./marketing.module.css";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <div className={styles.root}>{children}</div>;
}
