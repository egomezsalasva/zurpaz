"use client";

import { Modal } from "@/features/shared/modal/Modal";
import {
  estimateMonthlyChargeUsd,
  SCHEDULE_OPTIONS,
  type ScheduleCadence,
} from "@/features/shared/schedule/schedule";
import shared from "@/features/shared/shared.module.css";
import { formatCost } from "@/lib/cost";

export function ScheduleModal({
  titleId = "schedule-title",
  copy = "Choose how often active prompts should run.",
  value,
  onChange,
  onClose,
  onSave,
  radioName = "schedule",
  activePromptCount,
}: {
  titleId?: string;
  copy?: string;
  value: ScheduleCadence;
  onChange: (value: ScheduleCadence) => void;
  onClose: () => void;
  onSave: () => void;
  radioName?: string;
  /** When set, show ≈ monthly cost per cadence. */
  activePromptCount?: number;
}) {
  const showEstimates =
    typeof activePromptCount === "number" && activePromptCount >= 0;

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
        {SCHEDULE_OPTIONS.map((option) => {
          const monthly =
            showEstimates && typeof activePromptCount === "number"
              ? formatCost(
                  estimateMonthlyChargeUsd(activePromptCount, option.value),
                  { estimated: true },
                )
              : null;
          return (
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
              <span className={shared.optionRowHint}>
                <span>{option.hint}</span>
                {monthly ? (
                  <span className={shared.optionRowCost}>
                    {monthly} / month
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
