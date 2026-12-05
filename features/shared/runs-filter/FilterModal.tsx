"use client";

import vis from "@/features/dashboard/visibility/visibility.module.css";
import { Modal } from "@/features/shared/modal/Modal";
import {
  clampDayCount,
  clampSampleCount,
  DATE_FILTER_PRESETS,
  MAX_DAY_FILTER,
  MAX_SAMPLE_FILTER,
  type RunsFilter,
} from "@/features/shared/runs-filter/runs-filter";
import filterStyles from "@/features/shared/runs-filter/runs-filter.module.css";
import shared from "@/features/shared/shared.module.css";
import { ENGINE_LOGOS } from "@/lib/models";
import { ENGINES, type Engine, engineLabel } from "@/lib/runs/run-fields";

export function FilterModal({
  draftFilter,
  draftSampleCount,
  draftDayCount,
  draftEngines,
  onDraftFilterChange,
  onDraftSampleCountChange,
  onDraftDayCountChange,
  onDraftEnginesChange,
  onClose,
  onApply,
}: {
  draftFilter: RunsFilter;
  draftSampleCount: string;
  draftDayCount: string;
  /** When set, show an engines row (competitors). Empty array = all engines. */
  draftEngines?: Engine[];
  onDraftFilterChange: (filter: RunsFilter) => void;
  onDraftSampleCountChange: (value: string) => void;
  onDraftDayCountChange: (value: string) => void;
  onDraftEnginesChange?: (engines: Engine[]) => void;
  onClose: () => void;
  onApply: (filter: RunsFilter) => void;
}) {
  const customDaysSelected =
    draftFilter.kind === "lastDays" &&
    !DATE_FILTER_PRESETS.some((preset) => preset.days === draftFilter.days);
  const showEngines =
    draftEngines !== undefined && onDraftEnginesChange !== undefined;

  return (
    <Modal
      title="Filter runs"
      titleId="runs-filter-title"
      copy="Limit the dashboard to recent samples or a time window."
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
              name="runs-filter"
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
              name="runs-filter"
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
                name="runs-filter"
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
      {showEngines ? (
        <div
          className={filterStyles.engineSection}
          role="group"
          aria-label="Engines"
        >
          <p className={filterStyles.engineSectionLabel}>Engines</p>
          <div className={filterStyles.engineRow}>
            {ENGINES.map((engine) => {
              const checked =
                draftEngines.length === 0 || draftEngines.includes(engine);
              return (
                <label
                  key={engine}
                  className={
                    checked
                      ? `${filterStyles.engineChip} ${filterStyles.engineChipActive}`
                      : filterStyles.engineChip
                  }
                >
                  <input
                    type="checkbox"
                    className={filterStyles.engineChipInput}
                    checked={checked}
                    onChange={() => {
                      const selected =
                        draftEngines.length === 0
                          ? [...ENGINES]
                          : [...draftEngines];
                      const next = checked
                        ? selected.filter((item) => item !== engine)
                        : [...selected, engine];
                      // Keep at least one engine; empty stored list means all.
                      if (next.length === 0) return;
                      onDraftEnginesChange(
                        next.length === ENGINES.length ? [] : next,
                      );
                    }}
                  />
                  <span
                    className={
                      engine === "chatgpt"
                        ? `${filterStyles.engineLogo} ${filterStyles.logoChatgpt}`
                        : engine === "perplexity"
                          ? `${filterStyles.engineLogo} ${filterStyles.logoPerplexity}`
                          : `${filterStyles.engineLogo} ${filterStyles.logoGemini}`
                    }
                    style={{
                      WebkitMaskImage: `url(${ENGINE_LOGOS[engine]})`,
                      maskImage: `url(${ENGINE_LOGOS[engine]})`,
                    }}
                    aria-hidden
                  />
                  <span>{engineLabel(engine)}</span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
