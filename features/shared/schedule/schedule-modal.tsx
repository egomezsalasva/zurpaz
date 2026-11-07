"use client";

import shared from "@/features/shared/shared.module.css";
import { Modal } from "@/features/shared/modal/modal";
import {
  SCHEDULE_OPTIONS,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";

export function RecurringIcon() {
  return (
    <svg
      className={shared.iconInline}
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
  return (
    <Modal
      title="Run schedule"
      titleId={titleId}
      copy={copy}
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            className={shared.modalSecondary}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={shared.modalPrimary}
            onClick={onSave}
          >
            Save
          </button>
        </>
      }
    >
      <div
        className={shared.optionList}
        role="radiogroup"
        aria-label="Schedule cadence"
      >
        {SCHEDULE_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={
              value === option.value
                ? `${shared.optionRow} ${shared.optionRowActive}`
                : shared.optionRow
            }
          >
            <input
              type="radio"
              name={radioName}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className={shared.optionRowLabel}>{option.label}</span>
            <span className={shared.optionRowHint}>{option.hint}</span>
          </label>
        ))}
      </div>
    </Modal>
  );
}
