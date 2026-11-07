import styles from "@/features/prompts/prompts.module.css";

export function AiSparkleIcon() {
  return (
    <svg
      className={styles.suggestionIcon}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
    >
      <path
        d="M8 1.2 9.1 5.3 13.2 6.4 9.1 7.5 8 11.6 6.9 7.5 2.8 6.4 6.9 5.3Z"
        fill="currentColor"
      />
      <path
        d="M12.2 9.2 12.7 11 14.5 11.5 12.7 12 12.2 13.8 11.7 12 9.9 11.5 11.7 11Z"
        fill="currentColor"
      />
      <path
        d="M4.2 9.8 4.6 11.2 6 11.6 4.6 12 4.2 13.4 3.8 12 2.4 11.6 3.8 11.2Z"
        fill="currentColor"
      />
    </svg>
  );
}
