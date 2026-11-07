"use client";

import { AiSparkleIcon } from "@/features/prompts/icons/AiSparkleIcon";
import type { SuggestedPrompt } from "@/lib/suggested-prompt";
import styles from "@/features/prompts/prompts.module.css";

export function SuggestionBox({
  suggestion,
  onUse,
}: {
  suggestion: SuggestedPrompt;
  onUse: (text: string) => void;
}) {
  return (
    <div className={styles.suggestionBox}>
      <div className={styles.suggestionHead}>
        <h2 className={styles.suggestionTitle}>
          <AiSparkleIcon />
          AI suggested prompt
        </h2>
        <span className={styles.suggestionDay}>
          New each day · {suggestion.day}
        </span>
      </div>
      <p className={styles.suggestionText}>{suggestion.text}</p>
      <button
        type="button"
        className={styles.suggestionUse}
        onClick={() => onUse(suggestion.text)}
      >
        Use suggestion
      </button>
    </div>
  );
}
