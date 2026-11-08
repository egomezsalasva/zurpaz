import type { ReactNode } from "react";
import styles from "./onboarding.module.css";

export default function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <div className={styles.root}>{children}</div>;
}
