"use client";

import { useEffect, type ReactNode } from "react";
import shared from "@/features/shared/shared.module.css";

export function Modal({
  title,
  titleId,
  copy,
  children,
  actions,
  onClose,
  closeDisabled = false,
}: {
  title: string;
  titleId: string;
  copy?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !closeDisabled) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDisabled, onClose]);

  return (
    <div
      className={shared.modalBackdrop}
      role="presentation"
      onClick={() => {
        if (!closeDisabled) onClose();
      }}
    >
      <div
        className={shared.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={shared.modalHead}>
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className={shared.modalClose}
            aria-label="Close"
            disabled={closeDisabled}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {copy ? <div className={shared.modalCopy}>{copy}</div> : null}
        {children}
        {actions ? <div className={shared.modalActions}>{actions}</div> : null}
      </div>
    </div>
  );
}
