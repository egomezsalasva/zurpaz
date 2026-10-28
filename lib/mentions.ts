const ALIASES = ["21 Travel Rule", "21 Analytics"];

export function answerMentionsBrand(text: string): boolean {
  return ALIASES.some((alias) => {
    const body = alias
      .split(/\s+/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+");
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`,
      "iu",
    );
    return pattern.test(text);
  });
}
