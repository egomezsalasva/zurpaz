/** Inboxes for Request Access alerts. Sent separately so one bounce doesn't block the other. */
const REQUEST_ACCESS_TO = [
  "zurpazapp@gmail.com",
  "egomezsalasva@gmail.com",
] as const;
const RESEND_EMAILS_URL = "https://api.resend.com/emails";

function resendApiKey(): string | null {
  const key = process.env.RESEND_KEY ?? process.env.RESEND_API_KEY;
  if (typeof key !== "string" || !key.trim()) return null;
  return key.trim();
}

function resendFrom(): string {
  const from = process.env.RESEND_FROM;
  if (typeof from === "string" && from.trim()) return from.trim();
  // Must be a verified domain. onboarding@resend.dev can only send to zurpazapp@gmail.com.
  return "Zurpaz <contact@zurpaz.com>";
}

export async function sendRequestAccessEmail(input: {
  name: string;
  company: string;
  email: string;
}): Promise<void> {
  const apiKey = resendApiKey();
  if (!apiKey) {
    throw new Error("Email is not configured.");
  }

  const results = await Promise.allSettled(
    REQUEST_ACCESS_TO.map((to) => sendOne(apiKey, to, input)),
  );
  if (results.some((result) => result.status === "fulfilled")) return;

  const firstReject = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  const reason = firstReject?.reason;
  throw reason instanceof Error ? reason : new Error("Could not send email.");
}

async function sendOne(
  apiKey: string,
  to: string,
  input: { name: string; company: string; email: string },
): Promise<void> {
  const response = await fetch(RESEND_EMAILS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: resendFrom(),
      to: [to],
      subject: `Request Access: ${input.company}`,
      text: [
        "New Request Access submission",
        "",
        `Name: ${input.name}`,
        `Company: ${input.company}`,
        `Email: ${input.email}`,
      ].join("\n"),
    }),
  });

  if (response.ok) return;

  let detail = "Could not send email.";
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      typeof (body as { message?: unknown }).message === "string"
    ) {
      detail = (body as { message: string }).message;
    }
  } catch {
    // Keep default message.
  }
  throw new Error(detail);
}
