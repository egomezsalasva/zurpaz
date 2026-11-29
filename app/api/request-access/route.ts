import { connection } from "next/server";
import { sendRequestAccessEmail } from "@/lib/resend";

export async function POST(request: Request) {
  await connection();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const fields = readFields(payload);
  if (!fields) {
    return Response.json(
      { error: "Name, company, and email are required." },
      { status: 400 },
    );
  }

  try {
    await sendRequestAccessEmail(fields);
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not send request.";
    return Response.json({ error: message }, { status: 500 });
  }
}

function readFields(payload: unknown): {
  name: string;
  company: string;
  email: string;
} | null {
  if (typeof payload !== "object" || payload === null) return null;
  const record = payload as Record<string, unknown>;
  const name = readRequiredString(record.name);
  const company = readRequiredString(record.company);
  const email = readEmail(record.email);
  if (!name || !company || !email) return null;
  return { name, company, email };
}

function readRequiredString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readEmail(value: unknown): string | null {
  const email = readRequiredString(value);
  if (!email || !email.includes("@")) return null;
  return email;
}
