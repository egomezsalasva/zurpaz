"use client";

import { useActionState, useState } from "react";
import {
  addPromptAction,
  setPromptActiveAction,
  updatePromptAction,
} from "@/app/actions";
import { LANGUAGES, type Prompt } from "@/lib/prompt-fields";
import styles from "./page.module.css";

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
            <input
              name="country"
              required
              minLength={2}
              maxLength={2}
              placeholder="CH"
              defaultValue="CH"
            />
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

function PromptRow({ prompt }: { prompt: Prompt }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(
    async (previous: { error: string } | null, formData: FormData) => {
      const result = await updatePromptAction(previous, formData);
      if (!result) setEditing(false);
      return result;
    },
    null,
  );

  return (
    <li className={prompt.active ? styles.row : styles.rowInactive}>
      {editing ? (
        <form action={action} className={styles.editForm}>
          <input type="hidden" name="id" value={prompt.id} />
          <label>
            Prompt
            <textarea
              name="text"
              required
              rows={3}
              defaultValue={prompt.text}
            />
          </label>
          <div className={styles.fields}>
            <label>
              Country
              <input
                name="country"
                required
                minLength={2}
                maxLength={2}
                defaultValue={prompt.country}
              />
            </label>
            <label>
              Language
              <select name="language" defaultValue={prompt.language}>
                {LANGUAGES.map((language) => (
                  <option key={language} value={language}>
                    {language}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {state?.error ? <p className={styles.error}>{state.error}</p> : null}
          <div className={styles.rowActions}>
            <button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className={styles.promptText}>{prompt.text}</p>
          <div className={styles.meta}>
            <span>{prompt.country}</span>
            <span>{prompt.language}</span>
            <span>{prompt.active ? "Active" : "Off"}</span>
          </div>
          <div className={styles.rowActions}>
            <button type="button" onClick={() => setEditing(true)}>
              Edit
            </button>
            <form action={setPromptActiveAction}>
              <input type="hidden" name="id" value={prompt.id} />
              <input
                type="hidden"
                name="active"
                value={prompt.active ? "false" : "true"}
              />
              <button type="submit">
                {prompt.active ? "Turn off" : "Turn on"}
              </button>
            </form>
          </div>
        </>
      )}
    </li>
  );
}
