"use client";

import type { ReactNode } from "react";
import {
  ActionRequirementsGuide,
  type ActionRequirement,
} from "@/features/shared/ActionRequirementsGuide";
import shared from "@/features/shared/shared.module.css";

export type { ActionRequirement };

/**
 * Shows a hover checklist when an action is blocked.
 * Disabled buttons don't receive pointer events in Chrome, so the tip lives
 * on a wrapper and the child is forced to pointer-events: none.
 * Incomplete items stay clickable so users can jump to setup.
 */
export function DisabledActionTip({
  action,
  requirements,
  active,
  align = "center",
  children,
}: {
  /** Short phrase for “You need to do the following to …”. */
  action: string;
  requirements: ActionRequirement[];
  active: boolean;
  /** Use start for leftmost controls so the tip doesn’t slide under the sidenav. */
  align?: "center" | "start";
  children: ReactNode;
}) {
  if (!active || requirements.length === 0) return children;

  return (
    <span className={shared.disabledActionTip}>
      <span className={shared.disabledActionTipHit}>{children}</span>
      <span
        className={
          align === "start"
            ? `${shared.disabledActionTipBubble} ${shared.disabledActionTipBubbleStart}`
            : shared.disabledActionTipBubble
        }
        role="tooltip"
      >
        <ActionRequirementsGuide action={action} requirements={requirements} />
      </span>
    </span>
  );
}
