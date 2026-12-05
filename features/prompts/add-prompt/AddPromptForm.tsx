"use client";

import {
  type Dispatch,
  type FormEvent,
  type SetStateAction,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { addPromptAction } from "@/app/actions";
import page from "@/app/shell/app-chrome.module.css";
import { useCredits } from "@/app/shell/credits-provider";
import { CreditsNeededModal } from "@/features/prompts/CreditsNeededModal";
import styles from "@/features/prompts/prompts.module.css";
import {
  canAffordSample,
  estimateSampleChargeUsd,
} from "@/features/shared/schedule/schedule";
import {
  COUNTRIES,
  countryLabel,
  DEFAULT_COUNTRY,
  LANGUAGES,
} from "@/lib/prompts/prompt-fields";

export function AddPromptForm({
  draft,
  setDraft,
  activeCount,
  suggestionText,
  onSuggestionAdded,
}: {
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
  activeCount: number;
  suggestionText?: string;
  onSuggestionAdded?: () => void;
}) {
  const { credits } = useCredits();
  const [gateOpen, setGateOpen] = useState(false);
  const [addState, addAction, addPending] = useActionState(
    addPromptAction,
    null,
  );
  const wasPending = useRef(false);
  const pendingSuggestionAdd = useRef(false);
  const nextActive = activeCount + 1;
  const neededUsd = estimateSampleChargeUsd(nextActive);

  useEffect(() => {
    if (wasPending.current && !addPending) {
      if (!addState?.error) {
        setDraft("");
        if (pendingSuggestionAdd.current) {
          onSuggestionAdded?.();
        }
      }
      pendingSuggestionAdd.current = false;
    }
    wasPending.current = addPending;
  }, [addPending, addState, onSuggestionAdded, setDraft]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (!canAffordSample(credits.balanceUsd, nextActive)) {
      event.preventDefault();
      setGateOpen(true);
      return;
    }
    pendingSuggestionAdd.current = Boolean(
      suggestionText &&
        draft.trim().toLowerCase() === suggestionText.trim().toLowerCase(),
    );
  }

  return (
    <>
      <form action={addAction} className={styles.addForm} onSubmit={onSubmit}>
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
        {addState?.error ? (
          <p className={page.error}>{addState.error}</p>
        ) : null}
      </form>
      {gateOpen ? (
        <CreditsNeededModal
          nextActiveCount={nextActive}
          neededUsd={neededUsd}
          balanceUsd={credits.balanceUsd}
          onClose={() => setGateOpen(false)}
        />
      ) : null}
    </>
  );
}
