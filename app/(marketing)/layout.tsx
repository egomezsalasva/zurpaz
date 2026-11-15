import type { ReactNode } from "react";
// import { MarketingFooter } from "./MarketingFooter";
import { MarketingHeader } from "./MarketingHeader";
import styles from "./marketing.module.css";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.root}>
      <MarketingHeader />
      {children}
      {/* <MarketingFooter /> */}
    </div>
  );
}
