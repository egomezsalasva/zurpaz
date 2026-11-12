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
} from "@/lib/brand";
import { addPrompt, setPromptActive, updatePrompt } from "@/lib/prompts";
import { markTodaysSuggestionUsedIfMatches } from "@/lib/suggested-prompt";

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

export async function addPromptAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const text = String(formData.get("text") ?? "");
  try {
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
