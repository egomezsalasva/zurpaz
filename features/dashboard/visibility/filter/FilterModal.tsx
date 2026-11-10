"use client";

import { Modal } from "@/features/shared/modal/Modal";
import {
  clampDayCount,
  clampSampleCount,
  DATE_FILTER_PRESETS,
  MAX_DAY_FILTER,
  MAX_SAMPLE_FILTER,
  type VisibilityFilter,
} from "@/features/dashboard/visibility/filter/visibility-filter";
import shared from "@/features/shared/shared.module.css";
import vis from "@/features/dashboard/visibility/visibility.module.css";

export function FilterModal({
  draftFilter,
  draftSampleCount,
  draftDayCount,
  onDraftFilterChange,
  onDraftSampleCountChange,
  onDraftDayCountChange,
  onClose,
  onApply,
}: {
  draftFilter: VisibilityFilter;
  draftSampleCount: string;
  draftDayCount: string;
  onDraftFilterChange: (filter: VisibilityFilter) => void;
  onDraftSampleCountChange: (value: string) => void;
  onDraftDayCountChange: (value: string) => void;
  onClose: () => void;
  onApply: (filter: VisibilityFilter) => void;
}) {
  const customDaysSelected =
    draftFilter.kind === "lastDays" &&
    !DATE_FILTER_PRESETS.some((preset) => preset.days === draftFilter.days);

  return (
    <Modal
      title="Filter runs"
      titleId="visibility-filter-title"
      copy="Limit the chart and answers to recent samples or a time window."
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
            onClick={() => {
              const next =
                draftFilter.kind === "lastSamples"
                  ? {
                      kind: "lastSamples" as const,
                      count: clampSampleCount(Number(draftSampleCount)),
                    }
                  : draftFilter;
              onApply(next);
            }}
          >
            Apply
          </button>
        </>
      }
    >
      <div
        className={shared.optionList}
        role="radiogroup"
        aria-label="Run filter"
      >
        <div className={vis.filterInputGrid}>
          <label
            className={
              draftFilter.kind === "lastSamples"
                ? `${shared.optionRow} ${shared.optionRowActive}`
                : shared.optionRow
            }
          >
            <input
              type="radio"
              name="visibility-run-filter"
              checked={draftFilter.kind === "lastSamples"}
              onChange={() =>
                onDraftFilterChange({
                  kind: "lastSamples",
                  count: clampSampleCount(Number(draftSampleCount)),
                })
              }
            />
            <span className={shared.optionRowLabel}>Last runs</span>
            <span className={vis.filterCountRow}>
              <input
                type="number"
                min={1}
                max={MAX_SAMPLE_FILTER}
                className={vis.filterCountInput}
                value={draftSampleCount}
                onClick={(event) => event.stopPropagation()}
                onFocus={() =>
                  onDraftFilterChange({
                    kind: "lastSamples",
                    count: clampSampleCount(Number(draftSampleCount)),
                  })
                }
                onChange={(event) => {
                  onDraftSampleCountChange(event.target.value);
                  onDraftFilterChange({
                    kind: "lastSamples",
                    count: clampSampleCount(Number(event.target.value)),
                  });
                }}
              />
              {Number(draftSampleCount) > MAX_SAMPLE_FILTER ? (
                <span className={shared.optionRowHint}>
                  Max {MAX_SAMPLE_FILTER}
                </span>
              ) : null}
            </span>
          </label>
          <label
            className={
              customDaysSelected
                ? `${shared.optionRow} ${shared.optionRowActive}`
                : shared.optionRow
            }
          >
            <input
              type="radio"
              name="visibility-run-filter"
              checked={customDaysSelected}
              onChange={() =>
                onDraftFilterChange({
                  kind: "lastDays",
                  days: clampDayCount(Number(draftDayCount)),
                })
              }
            />
            <span className={shared.optionRowLabel}>Last days</span>
            <span className={vis.filterCountRow}>
              <input
                type="number"
                min={1}
                max={MAX_DAY_FILTER}
                className={vis.filterCountInput}
                value={draftDayCount}
                onClick={(event) => event.stopPropagation()}
                onFocus={() =>
                  onDraftFilterChange({
                    kind: "lastDays",
                    days: clampDayCount(Number(draftDayCount)),
                  })
                }
                onChange={(event) => {
                  onDraftDayCountChange(event.target.value);
                  onDraftFilterChange({
                    kind: "lastDays",
                    days: clampDayCount(Number(event.target.value)),
                  });
                }}
              />
              {Number(draftDayCount) > MAX_DAY_FILTER ? (
                <span className={shared.optionRowHint}>
                  Max {MAX_DAY_FILTER}
                </span>
              ) : null}
            </span>
          </label>
        </div>
        {DATE_FILTER_PRESETS.map((option) => {
          const checked =
            draftFilter.kind === "lastDays" && draftFilter.days === option.days;
          return (
            <label
              key={option.days}
              className={
                checked
                  ? `${shared.optionRow} ${shared.optionRowActive}`
                  : shared.optionRow
              }
            >
              <input
                type="radio"
                name="visibility-run-filter"
                checked={checked}
                onChange={() =>
                  onDraftFilterChange({
                    kind: "lastDays",
                    days: option.days,
                  })
                }
              />
              <span className={shared.optionRowLabel}>{option.label}</span>
              <span className={shared.optionRowHint}>{option.hint}</span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
