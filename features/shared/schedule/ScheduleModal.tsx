"use client";

import { Modal } from "@/features/shared/modal/Modal";
import {
  SCHEDULE_OPTIONS,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import shared from "@/features/shared/shared.module.css";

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
