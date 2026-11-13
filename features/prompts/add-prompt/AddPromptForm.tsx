"use client";

import {
  useActionState,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import { addPromptAction } from "@/app/actions";
import {
  COUNTRIES,
  countryLabel,
  DEFAULT_COUNTRY,
  LANGUAGES,
} from "@/lib/prompt-fields";
import styles from "@/features/prompts/prompts.module.css";
import page from "@/app/page.module.css";

export function AddPromptForm({
  draft,
  setDraft,
  suggestionText,
  onSuggestionAdded,
}: {
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
  suggestionText?: string;
  onSuggestionAdded?: () => void;
}) {
  const [addState, addAction, addPending] = useActionState(
    addPromptAction,
    null,
  );
  const wasPending = useRef(false);
  const pendingSuggestionAdd = useRef(false);

  useEffect(() => {
    if (wasPending.current && !addPending) {
      if (!addState?.error && pendingSuggestionAdd.current) {
        onSuggestionAdded?.();
      }
      pendingSuggestionAdd.current = false;
    }
    wasPending.current = addPending;
  }, [addPending, addState, onSuggestionAdded]);

  return (
    <form
      action={addAction}
      className={styles.addForm}
      onSubmit={() => {
        pendingSuggestionAdd.current = Boolean(
          suggestionText &&
            draft.trim().toLowerCase() === suggestionText.trim().toLowerCase(),
        );
      }}
    >
      <h2>Add a Prompt</h2>
      <label>
        Prompt
        <textarea
          name="text"
          required
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }}
          onDrop={(event) => {
            event.preventDefault();
            const text = event.dataTransfer.getData("text/plain").trim();
            if (text && text.toLowerCase() !== draft.trim().toLowerCase()) {
              setDraft(text);
            }
          }}
        />
      </label>
      <div className={styles.fields}>
        <label>
          Country
          <select name="country" required defaultValue={DEFAULT_COUNTRY}>
            {COUNTRIES.map((country) => (
              <option key={country.code} value={country.code}>
                {countryLabel(country.code)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Language
          <select name="language" defaultValue="en">
            {LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={addPending}>
          {addPending ? "Adding…" : "Add prompt"}
        </button>
      </div>
      {addState?.error ? <p className={page.error}>{addState.error}</p> : null}
    </form>
  );
}
