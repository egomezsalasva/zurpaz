"use server";

import { revalidatePath } from "next/cache";
import {
  addBrandDomain,
  addCompetitor,
  addCompetitorAlias,
  addCompetitorDomain,
  addProductName,
  removeBrandDomain,
  removeCompetitor,
  removeCompetitorAlias,
  removeCompetitorDomain,
  removeProductName,
  setBrandColor,
  setCompanyName,
  setCompetitorColor,
} from "@/lib/brand/brand";
import { assertCanAffordAnotherActivePrompt } from "@/lib/prompts/prompt-credit-gate";
import { addPrompt, readPrompts, setPromptActive } from "@/lib/prompts/prompts";
import { markTodaysSuggestionUsedIfMatches } from "@/lib/prompts/suggested-prompt";

export type ActionState = { error: string } | null;

export async function setCompanyNameAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await setCompanyName(String(formData.get("value") ?? ""));
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function saveCompanySettingsAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await setCompanyName(String(formData.get("companyName") ?? ""));
    if (formData.has("color")) {
      await setBrandColor(String(formData.get("color") ?? ""));
    }
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function addPromptAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const text = String(formData.get("text") ?? "");
  try {
    await assertCanAffordAnotherActivePrompt();
    await addPrompt({
      text,
      country: String(formData.get("country") ?? ""),
      language: String(formData.get("language") ?? ""),
    });
    await markTodaysSuggestionUsedIfMatches(text);
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  revalidatePath("/prompts");
  return null;
}

export async function addProductNameAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await addProductName(String(formData.get("value") ?? ""));
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function removeProductNameAction(
  formData: FormData,
): Promise<void> {
  await removeProductName(String(formData.get("value") ?? ""));
  revalidatePath("/");
}

export async function addBrandDomainAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await addBrandDomain(String(formData.get("value") ?? ""));
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function removeBrandDomainAction(
  formData: FormData,
): Promise<void> {
  await removeBrandDomain(String(formData.get("value") ?? ""));
  revalidatePath("/");
}

export async function addCompetitorAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await addCompetitor(String(formData.get("value") ?? ""));
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function removeCompetitorAction(
  formData: FormData,
): Promise<void> {
  await removeCompetitor(String(formData.get("value") ?? ""));
  revalidatePath("/");
}

export async function addCompetitorDomainAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await addCompetitorDomain(
      String(formData.get("competitor") ?? ""),
      String(formData.get("value") ?? ""),
    );
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function removeCompetitorDomainAction(
  formData: FormData,
): Promise<void> {
  await removeCompetitorDomain(
    String(formData.get("competitor") ?? ""),
    String(formData.get("value") ?? ""),
  );
  revalidatePath("/");
}

export async function addCompetitorAliasAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await addCompetitorAlias(
      String(formData.get("competitor") ?? ""),
      String(formData.get("value") ?? ""),
    );
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function removeCompetitorAliasAction(
  formData: FormData,
): Promise<void> {
  await removeCompetitorAlias(
    String(formData.get("competitor") ?? ""),
    String(formData.get("value") ?? ""),
  );
  revalidatePath("/");
}

export async function setCompetitorColorAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await setCompetitorColor(
      String(formData.get("competitor") ?? ""),
      String(formData.get("value") ?? ""),
    );
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function setBrandColorAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await setBrandColor(String(formData.get("value") ?? ""));
  } catch (error) {
    return { error: messageFrom(error) };
  }
  revalidatePath("/");
  return null;
}

export async function setPromptActiveAction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  if (active) {
    const prompts = await readPrompts();
    const current = prompts.find((prompt) => prompt.id === id);
    if (current && !current.active) {
      await assertCanAffordAnotherActivePrompt();
    }
  }
  await setPromptActive(id, active);
  revalidatePath("/");
  revalidatePath("/prompts");
}

function messageFrom(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Could not save the prompt.";
}
