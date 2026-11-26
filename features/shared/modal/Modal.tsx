"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !closeDisabled) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDisabled, onClose]);

  if (!mounted) return null;

  return createPortal(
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
            <svg
              width="11"
              height="11"
              viewBox="0 0 14 14"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M1 1L13 13M13 1L1 13"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        {copy ? <div className={shared.modalCopy}>{copy}</div> : null}
        {children}
        {actions ? <div className={shared.modalActions}>{actions}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
