import styles from "@/app/page.module.css";

export function SettingsIntegrations() {
  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        Connect third-party tools used from recommendations and elsewhere.
      </p>
      <section className={styles.tagSection}>
        <ul className={styles.tagList}>
          <li className={styles.tagRow}>
            <span className={styles.modelLabel}>
              <img
                src="/brands/gitlab.svg"
                alt=""
                width={18}
                height={18}
                className={styles.modelLogo}
              />
              GitLab
            </span>
            <span className={styles.modelName}>Coming soon</span>
          </li>
        </ul>
      </section>
    </div>
  );
}
