export function answerMentionsAlias(text: string, alias: string): boolean {
  const body = alias
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])`,
    "iu",
  );
  return pattern.test(text);
}

export function answerMentionsBrand(
  text: string,
  names: readonly string[],
): boolean {
  return names.some((name) => answerMentionsAlias(text, name));
}

export function sourceMatchesDomain(
  text: string,
  urls: readonly string[],
  domain: string,
): boolean {
  const body = domain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_-])${body}(?![\\p{L}\\p{N}_.-])`,
    "iu",
  );
  if (pattern.test(text)) return true;
  return urls.some((url) => hostMatches(url, domain));
}

function hostMatches(url: string, domain: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  return host === domain || host.endsWith(`.${domain}`);
}
