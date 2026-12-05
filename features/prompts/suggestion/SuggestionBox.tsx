"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { AiSparkleIcon } from "@/features/prompts/icons/AiSparkleIcon";
import styles from "@/features/prompts/prompts.module.css";
import { CheckMarkIcon } from "@/features/shared/icons/CheckMarkIcon";
import type { SuggestedPrompt } from "@/lib/prompts/suggested-prompt";

const VISIBLE_AFTER_SLIDE_PX = 82;

export function SuggestionBox({
  suggestion,
  added,
  alreadyInInput,
  onUse,
}: {
  suggestion: SuggestedPrompt;
  added: boolean;
  alreadyInInput: boolean;
  onUse: (text: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [collapseBy, setCollapseBy] = useState(0);
  const canUse = !added && !alreadyInInput;

  useLayoutEffect(() => {
    if (!added || !boxRef.current) {
      setCollapseBy(0);
      return;
    }
    // Transform doesn't free layout space — pull following content up.
    setCollapseBy(
      Math.max(0, boxRef.current.offsetHeight - VISIBLE_AFTER_SLIDE_PX),
    );
  }, [added]);

  return (
    <div
      ref={boxRef}
      className={
        added
          ? `${styles.suggestionBox} ${styles.suggestionBoxAdded}`
          : styles.suggestionBox
      }
      style={added ? { marginBottom: -collapseBy } : undefined}
    >
      <div className={styles.suggestionContent} aria-hidden={added}>
        <div className={styles.suggestionHead}>
          <h2 className={styles.suggestionTitle}>
            <AiSparkleIcon />
            Daily AI Suggested Prompt
          </h2>
          <span className={styles.suggestionDay}>{suggestion.day}</span>
        </div>
        <p
          className={
            canUse
              ? styles.suggestionText
              : `${styles.suggestionText} ${styles.suggestionTextDisabled}`
          }
          draggable={canUse}
          onDragStart={(event) => {
            if (!canUse) {
              event.preventDefault();
              return;
            }
            event.dataTransfer.setData("text/plain", suggestion.text);
            event.dataTransfer.effectAllowed = "copy";
          }}
        >
          {suggestion.text}
        </p>
      </div>
      <button
        type="button"
        className={added ? styles.suggestionAdded : styles.suggestionUse}
        disabled={!canUse}
        onClick={() => {
          if (canUse) onUse(suggestion.text);
        }}
      >
        {added ? (
          <>
            <span className={styles.suggestionAddedCheck} aria-hidden>
              <CheckMarkIcon size={12} withCircle={false} />
            </span>
            Daily Suggestion Added
          </>
        ) : (
          "Use suggestion"
        )}
      </button>
    </div>
  );
}
