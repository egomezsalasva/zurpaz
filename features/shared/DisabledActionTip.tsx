"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import shared from "@/features/shared/shared.module.css";

export type ActionRequirement = {
  label: string;
  done: boolean;
  /** Where to set this up when incomplete. Omit when the user is already there. */
  href?: string;
};

/**
 * Shows a hover checklist when an action is blocked.
 * Disabled buttons don't receive pointer events in Chrome, so the tip lives
 * on a wrapper and the child is forced to pointer-events: none.
 * Incomplete items stay clickable so users can jump to setup.
 */
export function DisabledActionTip({
  requirements,
  active,
  children,
}: {
  requirements: ActionRequirement[];
  active: boolean;
  children: ReactNode;
}) {
  if (!active || requirements.length === 0) return children;

  return (
    <span className={shared.disabledActionTip}>
      <span className={shared.disabledActionTipHit}>{children}</span>
      <span className={shared.disabledActionTipBubble} role="tooltip">
        <ul className={shared.disabledActionTipList}>
          {requirements.map((requirement) => (
            <li key={`${requirement.href ?? ""}:${requirement.label}`}>
              {requirement.done ? (
                <span className={shared.disabledActionTipDone}>
                  <span aria-hidden="true">✓</span>
                  {requirement.label}
                </span>
              ) : requirement.href ? (
                <Link
                  href={requirement.href}
                  className={shared.disabledActionTipLink}
                >
                  {requirement.label}
                </Link>
              ) : (
                <span className={shared.disabledActionTipPending}>
                  {requirement.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      </span>
    </span>
  );
}
