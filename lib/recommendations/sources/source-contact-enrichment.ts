import type { OpportunityContact } from "@/lib/recommendations/sources/recommendation-sources";
import { webSearchCitations } from "@/lib/runs/ask";

export type SourceContacts = {
  contactEmail: string | null;
  contactFormUrl: string | null;
  contacts: OpportunityContact[];
};

const FETCH_TIMEOUT_MS = 12_000;
const MAX_HTML_CHARS = 250_000;
const CONTACT_PATHS = [
  "/",
  "/contact",
  "/contact-us",
  "/press",
  "/press-room",
  "/newsroom",
  "/about",
  "/about-us",
  "/advertise",
  "/write-for-us",
  "/tips",
  "/submit",
  "/editorial",
] as const;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const MAILTO_RE = /mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi;
const HREF_RE = /href\s*=\s*["']([^"']+)["']/gi;
const LINKEDIN_IN_RE =
  /https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_%-]+\/?/gi;

const PRESS_LOCAL =
  /^(press|editorial|tips|newsroom|contact|editor|media|writers|submissions)@/i;
const FORM_HINT =
  /contact|press|tips|submit|advertise|write.?for.?us|editorial|newsroom|media/i;

export async function enrichSourceContacts(
  host: string,
): Promise<SourceContacts> {
  const fromSite = await crawlHostContacts(host);
  if (
    fromSite.contactEmail &&
    fromSite.contactFormUrl &&
    fromSite.contacts.length > 0
  ) {
    return fromSite;
  }

  const fromSearch = await searchHostContacts(host);
  return {
    contactEmail: fromSite.contactEmail ?? fromSearch.contactEmail,
    contactFormUrl: fromSite.contactFormUrl ?? fromSearch.contactFormUrl,
    contacts:
      (fromSite.contacts[0] ?? fromSearch.contacts[0])
        ? [(fromSite.contacts[0] ?? fromSearch.contacts[0])!]
        : [],
  };
}

async function crawlHostContacts(host: string): Promise<SourceContacts> {
  let contactEmail: string | null = null;
  let contactFormUrl: string | null = null;
  let contact: OpportunityContact | null = null;

  for (const path of CONTACT_PATHS) {
    const url = `https://${host}${path === "/" ? "" : path}`;
    let html: string;
    try {
      html = await fetchHtml(url);
    } catch {
      continue;
    }

    if (!contactEmail) {
      contactEmail = pickEmail(html, host);
    }
    if (!contactFormUrl) {
      contactFormUrl = pickFormUrl(html, url, host);
      if (!contactFormUrl && FORM_HINT.test(path) && hasForm(html)) {
        contactFormUrl = url;
      }
    }
    if (!contact) {
      contact = pickSitePerson(html);
    }
    if (contactEmail && contactFormUrl && contact) break;
  }

  return {
    contactEmail,
    contactFormUrl,
    contacts: contact ? [contact] : [],
  };
}

async function searchHostContacts(host: string): Promise<SourceContacts> {
  try {
    const result = await webSearchCitations(
      `For the publication website ${host}, find: (1) a press, editorial, tips, or contact email address; (2) a public tip/submit/contact/press form URL on ${host}; (3) one LinkedIn profile of an editor, writer, or outreach contact with their name and role. Prefer ${host} pages and linkedin.com/in profiles.`,
      "US",
    );
    const blob = `${result.answer}\n${result.citations
      .map((citation) => `${citation.title} ${citation.url}`)
      .join("\n")}`;

    const contactEmail = pickEmail(blob, host);
    let contactFormUrl: string | null = null;
    for (const citation of result.citations) {
      const citationHost = hostnameOf(citation.url);
      if (
        citationHost &&
        (citationHost === host || citationHost.endsWith(`.${host}`)) &&
        FORM_HINT.test(citation.url)
      ) {
        contactFormUrl = citation.url;
        break;
      }
    }
    if (!contactFormUrl) {
      const formMatch = blob.match(
        new RegExp(`https?://(?:www\\.)?${escapeRegExp(host)}[^\\s"'<>]*`, "i"),
      );
      if (formMatch && FORM_HINT.test(formMatch[0])) {
        contactFormUrl = formMatch[0];
      }
    }

    const linkedIn = blob.match(LINKEDIN_IN_RE)?.[0] ?? null;
    let contact: OpportunityContact | null = null;
    if (linkedIn) {
      const nameRole = parseNameRoleNearUrl(result.answer, linkedIn);
      contact = {
        name: nameRole.name || displayNameFromLinkedIn(linkedIn),
        role: nameRole.role || "Editor",
        profileUrl: linkedIn.replace(/\/$/, ""),
        source: "linkedin",
      };
    }

    return {
      contactEmail,
      contactFormUrl,
      contacts: contact ? [contact] : [],
    };
  } catch {
    return {
      contactEmail: null,
      contactFormUrl: null,
      contacts: [],
    };
  }
}

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "User-Agent": "zurpaz/1.0 (+source-contacts)",
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("text/html") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("xml") &&
    !contentType.includes("text/plain")
  ) {
    throw new Error(`unsupported content-type ${contentType || "unknown"}`);
  }
  const text = await response.text();
  return text.length > MAX_HTML_CHARS ? text.slice(0, MAX_HTML_CHARS) : text;
}

function pickEmail(text: string, host: string): string | null {
  const emails = new Set<string>();
  for (const match of text.matchAll(MAILTO_RE)) {
    if (match[1]) emails.add(match[1].toLowerCase());
  }
  for (const match of text.matchAll(EMAIL_RE)) {
    emails.add(match[0].toLowerCase());
  }

  const ranked = [...emails].filter((email) => {
    if (email.endsWith(".png") || email.endsWith(".jpg")) return false;
    if (email.includes("example.com") || email.includes("sentry.io")) {
      return false;
    }
    return true;
  });

  const domain = host.replace(/^www\./, "");
  const onDomain = ranked.filter((email) => email.endsWith(`@${domain}`));
  const pressOnDomain = onDomain.find((email) => PRESS_LOCAL.test(email));
  if (pressOnDomain) return pressOnDomain;
  if (onDomain[0]) return onDomain[0];
  const pressAny = ranked.find((email) => PRESS_LOCAL.test(email));
  return pressAny ?? null;
}

function pickFormUrl(
  html: string,
  pageUrl: string,
  host: string,
): string | null {
  let match: RegExpExecArray | null;
  HREF_RE.lastIndex = 0;
  while ((match = HREF_RE.exec(html))) {
    const href = match[1]?.trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;
    let absolute: string;
    try {
      absolute = new URL(href, pageUrl).toString();
    } catch {
      continue;
    }
    const absoluteHost = hostnameOf(absolute);
    if (
      !absoluteHost ||
      (absoluteHost !== host && !absoluteHost.endsWith(`.${host}`))
    ) {
      continue;
    }
    if (FORM_HINT.test(absolute) || FORM_HINT.test(href)) {
      return absolute;
    }
  }
  if (FORM_HINT.test(pageUrl) && hasForm(html)) return pageUrl;
  return null;
}

function hasForm(html: string): boolean {
  return /<form[\s>]/i.test(html);
}

function pickSitePerson(html: string): OpportunityContact | null {
  const linkedIn = html.match(LINKEDIN_IN_RE)?.[0];
  if (!linkedIn) return null;
  return {
    name: displayNameFromLinkedIn(linkedIn),
    role: "Editor",
    profileUrl: linkedIn.replace(/\/$/, ""),
    source: "site",
  };
}

function parseNameRoleNearUrl(
  answer: string,
  url: string,
): { name: string; role: string } {
  const index = answer.indexOf(url);
  const window =
    index >= 0
      ? answer.slice(Math.max(0, index - 120), index + url.length + 80)
      : answer.slice(0, 240);
  const named = window.match(
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\s*[,—(–-]\s*([^.\n]{3,60})/,
  );
  if (named) {
    return {
      name: named[1]?.trim() ?? "",
      role: named[2]?.trim().replace(/[,;]+$/, "") ?? "",
    };
  }
  return { name: "", role: "" };
}

function displayNameFromLinkedIn(url: string): string {
  try {
    const slug = new URL(url).pathname.split("/").filter(Boolean)[1] ?? "";
    return decodeURIComponent(slug)
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase())
      .trim();
  } catch {
    return "Contact";
  }
}

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
