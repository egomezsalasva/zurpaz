import { ZurpazLogo } from "@/features/shared/icons/ZurpazLogo";
import styles from "@/features/shared/page-loading.module.css";

export function PageLoading({ size = 32 }: { size?: number }) {
  return (
    <div className={styles.root} role="status" aria-label="Loading">
      <div className={styles.stack}>
        <span className={styles.spin}>
          <ZurpazLogo size={size} />
        </span>
        <span className={styles.label} aria-hidden>
          Loading...
        </span>
      </div>
    </div>
  );
}
