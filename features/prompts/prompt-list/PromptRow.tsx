"use client";

import { type FormEvent, useState } from "react";
import { setPromptActiveAction } from "@/app/actions";
import { useCredits } from "@/app/shell/credits-provider";
import { CreditsNeededModal } from "@/features/prompts/CreditsNeededModal";
import { ActiveToggle } from "@/features/prompts/prompt-list/ActiveToggle";
import styles from "@/features/prompts/prompts.module.css";
import {
  canAffordSample,
  estimateSampleChargeUsd,
} from "@/features/shared/schedule/schedule";
import { countryLabel, type Prompt } from "@/lib/prompts/prompt-fields";

export function PromptRow({
  prompt,
  activeCount,
}: {
  prompt: Prompt;
  activeCount: number;
}) {
  const { credits } = useCredits();
  const [gateOpen, setGateOpen] = useState(false);
  const nextActive = activeCount + 1;
  const neededUsd = estimateSampleChargeUsd(nextActive);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (prompt.active) return;
    if (!canAffordSample(credits.balanceUsd, nextActive)) {
      event.preventDefault();
      setGateOpen(true);
    }
  }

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
        <form action={setPromptActiveAction} onSubmit={onSubmit}>
          <input type="hidden" name="id" value={prompt.id} />
          <input
            type="hidden"
            name="active"
            value={prompt.active ? "false" : "true"}
          />
          <ActiveToggle active={prompt.active} />
        </form>
      </div>
      {gateOpen ? (
        <CreditsNeededModal
          nextActiveCount={nextActive}
          neededUsd={neededUsd}
          balanceUsd={credits.balanceUsd}
          onClose={() => setGateOpen(false)}
        />
      ) : null}
    </li>
  );
}
