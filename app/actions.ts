"use server";

import { revalidatePath } from "next/cache";
import { addPrompt, setPromptActive, updatePrompt } from "@/lib/prompts";

export type ActionState = { error: string } | null;

export async function addPromptAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await addPrompt({
      text: String(formData.get("text") ?? ""),
      country: String(formData.get("country") ?? ""),
      language: String(formData.get("language") ?? ""),
    });
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function updatePromptAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await updatePrompt(String(formData.get("id") ?? ""), {
      text: String(formData.get("text") ?? ""),
      country: String(formData.get("country") ?? ""),
      language: String(formData.get("language") ?? ""),
    });
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function setPromptActiveAction(formData: FormData): Promise<void> {
  await setPromptActive(
    String(formData.get("id") ?? ""),
    formData.get("active") === "true",
  );
  revalidatePath("/");
}

function messageFrom(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Could not save the prompt.";
}
