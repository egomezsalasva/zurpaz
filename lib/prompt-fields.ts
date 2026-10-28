export const LANGUAGES = ["en", "de"] as const;

export type Language = (typeof LANGUAGES)[number];

export type Prompt = {
  id: string;
  text: string;
  country: string;
  language: Language;
  active: boolean;
};

export function isLanguage(value: string): value is Language {
  return value === "en" || value === "de";
}
