"use client";

import { Modal } from "@/features/shared/modal/Modal";
import {
  clampSampleCount,
  DATE_FILTER_OPTIONS,
  MAX_SAMPLE_FILTER,
  type VisibilityFilter,
} from "@/features/dashboard/visibility/filter/visibility-filter";
import shared from "@/features/shared/shared.module.css";
import vis from "@/features/dashboard/visibility/visibility.module.css";

export function FilterModal({
  draftFilter,
  draftSampleCount,
  onDraftFilterChange,
  onDraftSampleCountChange,
  onClose,
  onApply,
}: {
  draftFilter: VisibilityFilter;
  draftSampleCount: string;
  onDraftFilterChange: (filter: VisibilityFilter) => void;
  onDraftSampleCountChange: (value: string) => void;
  onClose: () => void;
  onApply: (filter: VisibilityFilter) => void;
}) {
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
        {DATE_FILTER_OPTIONS.map((option) => {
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
