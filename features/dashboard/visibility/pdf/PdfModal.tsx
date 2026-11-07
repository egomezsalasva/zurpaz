"use client";

import { Modal } from "@/features/shared/modal/Modal";
import {
  PDF_EXPORT_OPTIONS,
  type PdfExportOptions,
} from "@/features/dashboard/visibility/pdf/visibility-pdf";
import shared from "@/features/shared/shared.module.css";

export function PdfModal({
  filterSummary,
  draftOptions,
  onDraftOptionsChange,
  onClose,
  onDownload,
}: {
  filterSummary: string;
  draftOptions: PdfExportOptions;
  onDraftOptionsChange: (options: PdfExportOptions) => void;
  onClose: () => void;
  onDownload: (options: PdfExportOptions) => void;
}) {
  return (
    <Modal
      title="Download PDF"
      titleId="visibility-pdf-title"
      copy={
        <>
          Choose what to include. The report uses your current filter (
          {filterSummary}).
        </>
      }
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
            disabled={
              !draftOptions.overall &&
              !draftOptions.engines &&
              !draftOptions.trend
            }
            onClick={() => onDownload(draftOptions)}
          >
            Download PDF
          </button>
        </>
      }
    >
      <div className={shared.optionList} role="group" aria-label="PDF sections">
        {PDF_EXPORT_OPTIONS.map((option) => {
          const checked = draftOptions[option.key];
          return (
            <label
              key={option.key}
              className={
                checked
                  ? `${shared.optionRow} ${shared.optionRowActive}`
                  : shared.optionRow
              }
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  onDraftOptionsChange({
                    ...draftOptions,
                    [option.key]: !draftOptions[option.key],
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
