"use client";

import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

export function AutoGrowTextarea({
  value,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.max(node.scrollHeight, 38)}px`;
  }, [value]);

  return (
    <textarea
      {...props}
      ref={ref}
      value={value}
      className={className}
      rows={1}
    />
  );
}
