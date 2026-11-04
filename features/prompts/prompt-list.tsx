"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { addPromptAction, setPromptActiveAction } from "@/app/actions";
import {
  COUNTRIES,
  countryLabel,
  DEFAULT_COUNTRY,
  LANGUAGES,
  type Prompt,
} from "@/lib/prompt-fields";
import styles from "@/app/page.module.css";

export function PromptList({ prompts }: { prompts: Prompt[] }) {
  const activeCount = prompts.filter((prompt) => prompt.active).length;
  const [addState, addAction, addPending] = useActionState(
    addPromptAction,
    null,
  );

  return (
    <div className={styles.stack}>
      <p className={styles.summary}>
        {prompts.length} prompts, {activeCount} active
      </p>

      <form action={addAction} className={styles.addForm}>
        <h2>Add a prompt</h2>
        <label>
          Prompt
          <textarea name="text" required rows={3} />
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
