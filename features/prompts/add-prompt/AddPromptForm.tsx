"use client";

import { useActionState, type Dispatch, type SetStateAction } from "react";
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
}: {
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
}) {
  const [addState, addAction, addPending] = useActionState(
    addPromptAction,
    null,
  );

  return (
    <form action={addAction} className={styles.addForm}>
      <h2>Add a prompt</h2>
      <label>
        Prompt
        <textarea
          name="text"
          required
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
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
