"use client";

import { useRef, useState, useTransition } from "react";
import styles from "@/app/shell/app-chrome.module.css";
import { RecurringIcon } from "@/features/shared/icons/RecurringIcon";
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";
import { normalizeHexColor } from "@/lib/brand/brand-fields";
import { pickDistinctColor } from "@/lib/brand/competitors";

export function EntityColorModal({
  title,
  titleId,
  currentColor,
  defaultColor,
  usedColors,
  onSave,
  onClose,
}: {
  title: string;
  titleId: string;
  currentColor: string | null;
  defaultColor: string;
  /** Colors already used by other entities on the chart. */
  usedColors?: string[];
  onSave: (value: string) => Promise<{ error: string } | null>;
  onClose: () => void;
}) {
  const [hex, setHex] = useState(currentColor ?? defaultColor);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ignoreBackdropCloseRef = useRef(false);
  const normalized = normalizeHexColor(hex);
  const canSave = normalized !== null;

  function handleClose() {
    // Native color pickers can click-through onto the modal backdrop when they close.
    if (ignoreBackdropCloseRef.current) {
      ignoreBackdropCloseRef.current = false;
      return;
    }
    onClose();
  }

  function saveColor(value: string) {
    const next = normalizeHexColor(value);
    if (!next) {
      setError("Enter a color like #0f8f78.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await onSave(next);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setHex(next);
    });
  }

  function resetColor() {
    setError(null);
    startTransition(async () => {
      const result = await onSave("");
      if (result?.error) {
        setError(result.error);
        return;
      }
      setHex(defaultColor);
    });
  }

  function suggestAnotherColor() {
    const next = pickDistinctColor(usedColors ?? [], [
      hex,
      normalized ?? "",
      defaultColor,
      currentColor ?? "",
    ]);
    setHex(next);
    setError(null);
  }

  return (
    <Modal
      title={title}
      titleId={titleId}
      onClose={handleClose}
      closeDisabled={pending}
      actions={
        <>
          <button
            type="button"
            className={shared.modalSecondary}
            disabled={pending || currentColor === null}
            onClick={resetColor}
          >
            Reset
          </button>
          <button
            type="button"
            className={shared.modalPrimary}
            disabled={pending || !canSave}
            onClick={() => saveColor(hex)}
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className={styles.competitorColorModalRow}>
        <label className={styles.competitorColorPickerWrap}>
          <span className={styles.competitorColorPickerFace} aria-hidden>
            <span
              className={styles.competitorColorPickerSwatch}
              style={{ background: normalized ?? defaultColor }}
            />
          </span>
          <input
            type="color"
            className={styles.competitorColorPickerInput}
            value={normalized ?? defaultColor}
            disabled={pending}
            aria-label="Color picker"
            onInput={(event) => {
              setHex(event.currentTarget.value);
              setError(null);
            }}
            onChange={(event) => {
              // Closing the system picker often click-throughs onto the backdrop.
              ignoreBackdropCloseRef.current = true;
              setHex(event.currentTarget.value);
              setError(null);
            }}
          />
        </label>
        <input
          value={hex}
          onChange={(event) => {
            setHex(event.currentTarget.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              saveColor(hex);
            }
          }}
          placeholder="#0f8f78"
          aria-label="Color hex"
          className={styles.competitorColorHexInput}
          disabled={pending}
        />
        <button
          type="button"
          className={styles.competitorColorSuggest}
          disabled={pending}
          onClick={suggestAnotherColor}
          aria-label="Another color"
          title="Another color"
        >
          <RecurringIcon />
        </button>
      </div>
      {error || (hex.trim() && !normalized) ? (
        <p className={styles.error}>
          {error ?? "Enter a valid hex color like #0f8f78."}
        </p>
      ) : null}
    </Modal>
  );
}
