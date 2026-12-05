import styles from "@/features/onboarding/onboarding.module.css";
import {
  type Country,
  DEFAULT_COUNTRY,
  inferPromptCountry,
  inferPromptLanguage,
  type Language,
} from "@/lib/prompts/prompt-fields";

export const STEPS = [
  { id: "company", label: "Company" },
  { id: "product", label: "Product" },
  { id: "domain", label: "Domain" },
  { id: "prompts", label: "Prompts" },
  { id: "competitors", label: "Competitors" },
  { id: "password", label: "Password" },
] as const;

export type Step = (typeof STEPS)[number]["id"];

export type PromptDraft = {
  text: string;
  country: Country;
  countryLocked: boolean;
  language: Language;
  languageLocked: boolean;
};

export function createPromptDraft(text = ""): PromptDraft {
  return {
    text,
    country: text.trim() ? inferPromptCountry(text) : DEFAULT_COUNTRY,
    countryLocked: false,
    language: text.trim() ? inferPromptLanguage(text) : "en",
    languageLocked: false,
  };
}

export function stepCanSkip(step: Step): boolean {
  return (
    step === "product" ||
    step === "domain" ||
    step === "prompts" ||
    step === "competitors" ||
    step === "password"
  );
}

export function renderStepTitle(step: Step) {
  const titles: Record<Step, string> = {
    company: "What’s your company name?",
    product: "Any product name to track?",
    domain: "What are your company domains?",
    prompts: "Add prompts to track",
    competitors: "Who are your competitors?",
    password: "Change your password?",
  };
  return <h1 className={styles.title}>{titles[step]}</h1>;
}

export function renderStepCopy(step: Step) {
  const copy: Record<Step, string> = {
    company:
      "Used as your workspace name and searched in AI answers along with products.",
    product: "Optional product names or aliases engines might use.",
    domain:
      "Used for website improvement recommendations and more accurate visibility and citations.",
    prompts:
      "You need at least one active prompt to run Brand Visibility. You can add more later.",
    competitors: "So we can compare your brand against others in AI answers.",
    password:
      "Set a new password for this account, or skip to keep the invite one. If you forget the new password, contact whoever invited you to this account.",
  };
  return <p className={styles.copy}>{copy[step]}</p>;
}
