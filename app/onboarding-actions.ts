"use server";

import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import {
  addBrandDomain,
  addCompetitor,
  addProductName,
  readBrand,
  setCompanyName,
} from "@/lib/brand";
import { markOnboardingComplete } from "@/lib/onboarding";
import {
  DEFAULT_COUNTRY,
  inferPromptLanguage,
  isCountry,
  isLanguage,
} from "@/lib/prompt-fields";
import { addPrompt } from "@/lib/prompts";

export type OnboardingActionState = { error: string } | { ok: true } | null;

export async function saveOnboardingCompanyAction(
  companyName: string,
): Promise<OnboardingActionState> {
  try {
    const name = companyName.trim();
    if (!name) return { error: "Company name is required." };
    await setCompanyName(name);
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

export async function saveOnboardingProductAction(
  productNames: string[],
): Promise<OnboardingActionState> {
  try {
    const brand = await readBrand();
    for (const raw of productNames) {
      const name = raw.trim();
      if (!name) continue;
      if (
        sameText(brand.companyName, name) ||
        brand.productNames.some((item) => sameText(item, name))
      ) {
        continue;
      }
      await addProductName(name);
      brand.productNames.push(name);
    }
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

export async function saveOnboardingDomainAction(
  domains: string[],
): Promise<OnboardingActionState> {
  try {
    for (const raw of domains) {
      const value = raw.trim();
      if (!value) continue;
      try {
        await addBrandDomain(value);
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "That domain is already in the list."
        ) {
          continue;
        }
        throw error;
      }
    }
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

export async function saveOnboardingPromptsAction(
  prompts: { text: string; country: string; language?: string }[],
): Promise<OnboardingActionState> {
  try {
    for (const prompt of prompts) {
      const text = prompt.text.trim();
      if (!text) continue;
      const country = isCountry(prompt.country)
        ? prompt.country
        : DEFAULT_COUNTRY;
      const rawLanguage = prompt.language ?? "";
      const language = isLanguage(rawLanguage)
        ? rawLanguage
        : inferPromptLanguage(text);
      await addPrompt({
        text,
        country,
        language,
      });
    }
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

export async function saveOnboardingCompetitorsAction(
  names: string[],
): Promise<OnboardingActionState> {
  try {
    const brand = await readBrand();
    for (const raw of names) {
      const name = raw.trim();
      if (!name) continue;
      if (brand.competitors.some((item) => sameText(item.name, name))) continue;
      await addCompetitor(name);
      brand.competitors.push({
        name,
        domains: [],
        aliases: [],
        brandColor: null,
        brandColorHistory: [],
      });
    }
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

export async function completeOnboardingAction(): Promise<OnboardingActionState> {
  try {
    await markOnboardingComplete();
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

export async function updateOnboardingPasswordAction(
  newPassword: string,
): Promise<OnboardingActionState> {
  try {
    const password = newPassword.trim();
    if (!password) return { error: "Enter a new password, or skip." };
    if (password.length < 8) {
      return { error: "Password must be at least 8 characters." };
    }

    const { userId } = await auth();
    if (!userId) return { error: "You need to be signed in." };

    const client = await clerkClient();
    await client.users.updateUser(userId, { password });
    return { ok: true };
  } catch (error) {
    return { error: messageFrom(error) };
  }
}

function sameText(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function messageFrom(error: unknown): string {
  if (isClerkAPIResponseError(error)) {
    const detail = error.errors[0];
    const message = detail?.longMessage?.trim() || detail?.message?.trim();
    if (message) return message;
  }
  if (error instanceof Error && error.message.trim()) {
    if (error.message === "Unprocessable Entity") {
      return "That password can’t be used. Try a stronger one.";
    }
    return error.message;
  }
  return "Something went wrong.";
}
