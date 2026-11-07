import styles from "./brand-label.module.css";

export function BrandLabel({ children }: { children: React.ReactNode }) {
  return <p className={styles.label}>{children}</p>;
}
