"use client";

import { useState, type ReactNode } from "react";
import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";

export function ConfirmRemoveModal({
  title,
  titleId,
  copy,
  confirmLabel = "Remove",
  onConfirm,
  onClose,
}: {
  title: string;
  titleId: string;
  copy?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);

  async function confirm() {
    if (pending) return;
    setPending(true);
    try {
      await onConfirm();
      onClose();
    } catch {
      setPending(false);
    }
  }

  return (
    <Modal
      title={title}
      titleId={titleId}
      copy={copy}
      onClose={onClose}
      closeDisabled={pending}
      actions={
        <>
          <button
            type="button"
            className={shared.modalSecondary}
            disabled={pending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={shared.modalPrimary}
            disabled={pending}
            onClick={() => void confirm()}
          >
            {pending ? "Removing…" : confirmLabel}
          </button>
        </>
      }
    />
  );
}
