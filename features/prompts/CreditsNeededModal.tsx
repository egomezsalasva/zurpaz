"use client";

import { Modal } from "@/features/shared/modal/Modal";
import shared from "@/features/shared/shared.module.css";
import { formatCredit } from "@/lib/cost";

export function CreditsNeededModal({
  nextActiveCount,
  neededUsd,
  balanceUsd,
  onClose,
}: {
  nextActiveCount: number;
  neededUsd: number;
  balanceUsd: number;
  onClose: () => void;
}) {
  return (
    <Modal
      title="Not enough credit"
      titleId="credits-needed-title"
      copy={
        <>
          You need ≈{formatCredit(neededUsd)} for {nextActiveCount} active{" "}
          {nextActiveCount === 1 ? "prompt" : "prompts"}, but you have{" "}
          {formatCredit(balanceUsd)}. Top up with Get credit in the top bar, or
          deactivate some prompts.
        </>
      }
      onClose={onClose}
      actions={
        <button type="button" className={shared.modalPrimary} onClick={onClose}>
          Got it
        </button>
      }
    />
  );
}
