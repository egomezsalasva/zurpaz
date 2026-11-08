import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import {
  isCountry,
  isLanguage,
  type Language,
  type Prompt,
} from "@/lib/prompt-fields";

const dataDir = path.join(process.cwd(), "data");
const promptsPath = path.join(dataDir, "prompts.json");

export async function readPrompts(): Promise<Prompt[]> {
  await connection();

  try {
    return parsePromptFile(await readFile(promptsPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }

  const empty: Prompt[] = [];
  await writePrompts(empty);
  return empty;
}

export async function addPrompt(input: {
  text: string;
  country: string;
  language: string;
}): Promise<Prompt> {
  const prompt: Prompt = {
    id: randomUUID(),
    text: requireText(input.text),
    country: requireCountry(input.country),
    language: requireLanguage(input.language),
    active: true,
  };
  const prompts = await readStoredPrompts();
  prompts.push(prompt);
  await writePrompts(prompts);
  return prompt;
}

export async function updatePrompt(
  id: string,
  input: { text: string; country: string; language: string },
): Promise<void> {
  const prompts = await readStoredPrompts();
  const prompt = requirePrompt(prompts, id);
  prompt.text = requireText(input.text);
  prompt.country = requireCountry(input.country);
  prompt.language = requireLanguage(input.language);
  await writePrompts(prompts);
}

export async function setPromptActive(
  id: string,
  active: boolean,
): Promise<void> {
  const prompts = await readStoredPrompts();
  const prompt = requirePrompt(prompts, id);
  prompt.active = active;
  await writePrompts(prompts);
}

async function readStoredPrompts(): Promise<Prompt[]> {
  try {
    return parsePromptFile(await readFile(promptsPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    return [];
  }
}

async function writePrompts(prompts: Prompt[]): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.prompts-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, serialize(prompts));
  await rename(temporaryPath, promptsPath);
}

function parsePromptFile(raw: string): Prompt[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("data/prompts.json must be an array.");
  }
  return parsed.map((entry) => {
    if (!isRecord(entry)) {
      throw new Error("A stored prompt is not an object.");
    }
    const id = entry.id;
    if (typeof id !== "string" || id.length === 0) {
      throw new Error("A stored prompt is missing an id.");
    }
    return {
      id,
      text: requireText(entry.text),
      country: requireCountry(entry.country),
      language: requireLanguage(entry.language),
      active: entry.active === true,
    };
  });
}

function requirePrompt(prompts: Prompt[], id: string): Prompt {
  const prompt = prompts.find((item) => item.id === id);
  if (!prompt) throw new Error("That prompt is no longer in the list.");
  return prompt;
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

function serialize(prompts: Prompt[]): string {
  return `${JSON.stringify(prompts, null, 2)}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMissingFile(error: unknown): boolean {
  return isNodeError(error) && error.code === "ENOENT";
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}
