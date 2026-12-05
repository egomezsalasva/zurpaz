"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import styles from "@/app/shell/app-chrome.module.css";

/** Horizontal tablist with a sliding underline, same motion as the sidenav indicator. */
export function SlidingTabList({
  activeKey,
  "aria-label": ariaLabel,
  className,
  children,
}: {
  activeKey: string;
  "aria-label": string;
  className?: string;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
  } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const root: HTMLDivElement = list;

    function update() {
      const active = root.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!active) {
        setIndicator(null);
        return;
      }
      setIndicator({
        left: active.offsetLeft,
        width: active.offsetWidth,
      });
    }

    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  }, [activeKey, children]);

  return (
    <div
      ref={listRef}
      className={`${styles.tabList} ${styles.slidingTabs}${className ? ` ${className}` : ""}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span
        className={
          indicator
            ? `${styles.tabIndicator} ${styles.tabIndicatorVisible}`
            : styles.tabIndicator
        }
        style={
          indicator
            ? { left: indicator.left, width: indicator.width }
            : undefined
        }
        aria-hidden
      />
      {children}
    </div>
  );
}
