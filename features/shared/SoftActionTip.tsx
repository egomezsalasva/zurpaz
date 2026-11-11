"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import shared from "@/features/shared/shared.module.css";

/** Non-blocking hover tip for optional next steps. */
export function SoftActionTip({
  message,
  href,
  linkLabel,
  active,
  placement = "bottom",
  children,
}: {
  message: string;
  href?: string;
  linkLabel?: string;
  active: boolean;
  placement?: "top" | "bottom";
  children: ReactNode;
}) {
  if (!active) return children;

  return (
    <span className={shared.softActionTip}>
      {children}
      <span
        className={
          placement === "top"
            ? `${shared.softActionTipBubble} ${shared.softActionTipBubbleTop}`
            : shared.softActionTipBubble
        }
        role="tooltip"
      >
        {message}
        {href && linkLabel ? (
          <>
            {" "}
            <Link href={href} className={shared.disabledActionTipLink}>
              {linkLabel}
            </Link>
          </>
        ) : null}
      </span>
    </span>
  );
}
