import styles from "@/app/page.module.css";

export default function RecommendationsPromptsPage() {
  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        For each prompt, this view checks that prompt’s visibility and turns
        proven AEO methods into actionable tasks to improve it — focused only on
        that prompt, without a competitor scan.
      </p>
    </div>
  );
}
