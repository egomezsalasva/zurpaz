"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addPromptAction, setPromptActiveAction } from "@/app/actions";
import {
  COUNTRIES,
  countryLabel,
  DEFAULT_COUNTRY,
  LANGUAGES,
  type Prompt,
} from "@/lib/prompt-fields";
import type { SuggestedPrompt } from "@/lib/suggested-prompt";
import styles from "@/app/page.module.css";

export function PromptList({
  prompts,
  suggestion,
}: {
  prompts: Prompt[];
  suggestion: SuggestedPrompt;
}) {
  const activeCount = prompts.filter((prompt) => prompt.active).length;
  const [addState, addAction, addPending] = useActionState(
    addPromptAction,
    null,
  );
  const [draft, setDraft] = useState("");

  return (
    <div className={styles.stack}>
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
              {countryOptions()}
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
        {addState?.error ? (
          <p className={styles.error}>{addState.error}</p>
        ) : null}
      </form>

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
          onClick={() => setDraft(suggestion.text)}
        >
          Use suggestion
        </button>
      </div>

      <p className={styles.summary}>
        {prompts.length} prompts, {activeCount} active
      </p>

      <ul className={styles.list}>
        {prompts.map((prompt) => (
          <PromptRow key={prompt.id} prompt={prompt} />
        ))}
      </ul>
    </div>
  );
}

function countryOptions() {
  return COUNTRIES.map((country) => (
    <option key={country.code} value={country.code}>
      {countryLabel(country.code)}
    </option>
  ));
}

function PromptRow({ prompt }: { prompt: Prompt }) {
  return (
    <li className={prompt.active ? styles.row : styles.rowInactive}>
      <div className={styles.promptHead}>
        <div>
          <p className={styles.promptText}>{prompt.text}</p>
          <div className={styles.meta}>
            <span>{countryLabel(prompt.country)}</span>
            <span>{prompt.language}</span>
          </div>
        </div>
        <form action={setPromptActiveAction}>
          <input type="hidden" name="id" value={prompt.id} />
          <input
            type="hidden"
            name="active"
            value={prompt.active ? "false" : "true"}
          />
          <ActiveToggle active={prompt.active} />
        </form>
      </div>
    </li>
  );
}

function ActiveToggle({ active }: { active: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={active ? `${styles.toggle} ${styles.toggleOn}` : styles.toggle}
      aria-pressed={active}
      aria-label={active ? "On" : "Off"}
      disabled={pending}
    >
      <span className={styles.toggleKnob} />
    </button>
  );
}

function AiSparkleIcon() {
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
