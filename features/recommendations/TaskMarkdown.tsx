import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function stripUrlProtocol(value: string): string {
  return value.replace(/^https?:\/\//i, "");
}

function linkLabel(children: ReactNode, href?: string): ReactNode {
  if (typeof children === "string") {
    return stripUrlProtocol(children);
  }
  if (
    Array.isArray(children) &&
    children.every((part) => typeof part === "string")
  ) {
    return stripUrlProtocol(children.join(""));
  }
  if (
    href &&
    (children === undefined ||
      children === null ||
      children === href ||
      children === stripUrlProtocol(href))
  ) {
    return stripUrlProtocol(href);
  }
  return children;
}

export function TaskMarkdown({
  text,
  className,
}: {
  text: string;
  className: string;
}) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {linkLabel(children, href)}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
