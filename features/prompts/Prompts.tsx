"use client";

import { useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { AddPromptForm } from "@/features/prompts/add-prompt/AddPromptForm";
import { PromptRow } from "@/features/prompts/prompt-list/PromptRow";
import prompts from "@/features/prompts/prompts.module.css";
import { SuggestionBox } from "@/features/prompts/suggestion/SuggestionBox";
import type { Prompt } from "@/lib/prompts/prompt-fields";
import type { SuggestedPrompt } from "@/lib/prompts/suggested-prompt";

export function Prompts({
  prompts: promptItems,
  suggestion,
}: {
  prompts: Prompt[];
  suggestion: SuggestedPrompt | null;
}) {
  const activeCount = promptItems.filter((prompt) => prompt.active).length;
  const [draft, setDraft] = useState("");
  const [suggestionAdded, setSuggestionAdded] = useState(
    suggestion?.used === true,
  );
  const suggestionInDraft = Boolean(
    suggestion &&
      draft.trim().toLowerCase() === suggestion.text.trim().toLowerCase(),
  );

  return (
    <div className={styles.stack}>
      <div className={prompts.composer}>
        <AddPromptForm
          draft={draft}
          setDraft={setDraft}
          activeCount={activeCount}
          suggestionText={suggestion?.used ? undefined : suggestion?.text}
          onSuggestionAdded={() => {
            setSuggestionAdded(true);
            setDraft("");
          }}
        />
        {suggestion ? (
          <SuggestionBox
            suggestion={suggestion}
            added={suggestionAdded || suggestion.used === true}
            alreadyInInput={suggestionInDraft}
            onUse={setDraft}
          />
        ) : null}
      </div>
      <p className={styles.summary}>
        {promptItems.length} prompts, {activeCount} active
      </p>
      <ul className={prompts.list}>
        {promptItems.map((prompt) => (
          <PromptRow
            key={prompt.id}
            prompt={prompt}
            activeCount={activeCount}
          />
        ))}
      </ul>
    </div>
  );
}
