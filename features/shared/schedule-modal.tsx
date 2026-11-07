"use client";

import { useEffect } from "react";
import styles from "@/app/page.module.css";
import shared from "@/features/shared/shared.module.css";
import {
  SCHEDULE_OPTIONS,
  type ScheduleCadence,
} from "@/features/shared/schedule";

export function RecurringIcon() {
  return (
    <svg
      className={shared.scheduleIcon}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
    >
      <path
        d="M13.2 8a5.2 5.2 0 0 0-8.9-3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M3.4 2.6v2.6h2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2.8 8a5.2 5.2 0 0 0 8.9 3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M12.6 13.4v-2.6h-2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ScheduleModal({
  titleId = "schedule-title",
  copy,
  value,
  onChange,
  onClose,
  onSave,
  radioName = "schedule",
}: {
  titleId?: string;
  copy: string;
  value: ScheduleCadence;
  onChange: (value: ScheduleCadence) => void;
  onClose: () => void;
  onSave: () => void;
  radioName?: string;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className={styles.modalBackdrop} role="presentation" onClick={onClose}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHead}>
          <h2 id={titleId}>Run schedule</h2>
          <button
            type="button"
            className={styles.modalClose}
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <p className={styles.modalCopy}>{copy}</p>
        <div
          className={shared.scheduleOptions}
          role="radiogroup"
          aria-label="Schedule cadence"
        >
          {SCHEDULE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={
                value === option.value
                  ? `${shared.scheduleOption} ${shared.scheduleOptionActive}`
                  : shared.scheduleOption
              }
            >
              <input
                type="radio"
                name={radioName}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
              />
              <span className={shared.scheduleOptionLabel}>{option.label}</span>
              <span className={shared.scheduleOptionHint}>{option.hint}</span>
            </label>
          ))}
        </div>
        <div className={styles.modalActions}>
          <button
            type="button"
            className={styles.modalSecondary}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.modalPrimary}
            onClick={onSave}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
