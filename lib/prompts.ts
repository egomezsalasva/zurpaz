import { and, asc, eq } from "drizzle-orm";
import {
  isCountry,
  isLanguage,
  type Language,
  type Prompt,
} from "@/lib/prompt-fields";
import { getDb } from "@/lib/db";
import { prompts, type PromptRow } from "@/lib/db/schema";
import { withWorkspace } from "@/lib/workspace";

export async function readPrompts(): Promise<Prompt[]> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(prompts)
      .where(eq(prompts.workspaceId, workspace.id))
      .orderBy(asc(prompts.createdAt));
    return rows.map(toPrompt);
  });
}

export async function addPrompt(input: {
  text: string;
  country: string;
  language: string;
}): Promise<Prompt> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const inserted = await db
      .insert(prompts)
      .values({
        workspaceId: workspace.id,
        text: requireText(input.text),
        country: requireCountry(input.country),
        language: requireLanguage(input.language),
        active: true,
      })
      .returning();
    return toPrompt(inserted[0]!);
  });
}

export async function updatePrompt(
  id: string,
  input: { text: string; country: string; language: string },
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const updated = await db
      .update(prompts)
      .set({
        text: requireText(input.text),
        country: requireCountry(input.country),
        language: requireLanguage(input.language),
      })
      .where(and(eq(prompts.id, id), eq(prompts.workspaceId, workspace.id)))
      .returning({ id: prompts.id });
    if (!updated[0]) {
      throw new Error("That prompt is no longer in the list.");
    }
  });
}

export async function setPromptActive(
  id: string,
  active: boolean,
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const updated = await db
      .update(prompts)
      .set({ active })
      .where(and(eq(prompts.id, id), eq(prompts.workspaceId, workspace.id)))
      .returning({ id: prompts.id });
    if (!updated[0]) {
      throw new Error("That prompt is no longer in the list.");
    }
  });
}

function toPrompt(row: PromptRow): Prompt {
  return {
    id: row.id,
    text: row.text,
    country: row.country,
    language: requireLanguage(row.language),
    active: row.active,
  };
}

function requireText(value: unknown): string {
  if (typeof value !== "string") throw new Error("Prompt text is required.");
  const text = value.trim();
  if (text.length === 0) throw new Error("Prompt text is required.");
  if (text.length > 1000) {
    throw new Error("Prompt text must be 1000 characters or fewer.");
  }
  return text;
}

function requireCountry(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Country must be one of the listed countries.");
  }
  const country = value.trim().toUpperCase();
  if (!isCountry(country)) {
    throw new Error("Country must be one of the listed countries.");
  }
  return country;
}

function requireLanguage(value: unknown): Language {
  if (typeof value !== "string" || !isLanguage(value)) {
    throw new Error("Language must be en or de.");
  }
  return value;
}
