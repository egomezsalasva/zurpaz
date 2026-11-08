"use client";

import { setPromptActiveAction } from "@/app/actions";
import { ActiveToggle } from "@/features/prompts/prompt-list/ActiveToggle";
import { countryLabel, type Prompt } from "@/lib/prompt-fields";
import styles from "@/features/prompts/prompts.module.css";

export function PromptRow({ prompt }: { prompt: Prompt }) {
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
