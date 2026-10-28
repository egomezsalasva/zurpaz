export const LANGUAGES = ["en", "de"] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_COUNTRY = "US";

export const COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "FR", name: "France" },
  { code: "DE", name: "Germany" },
  { code: "IT", name: "Italy" },
  { code: "LI", name: "Liechtenstein" },
  { code: "SE", name: "Sweden" },
  { code: "CH", name: "Switzerland" },
  { code: "GB", name: "United Kingdom" },
] as const;

export type Country = (typeof COUNTRIES)[number]["code"];

export function isCountry(value: string): value is Country {
  return COUNTRIES.some((country) => country.code === value);
}

export function countryLabel(code: string): string {
  const country = COUNTRIES.find((item) => item.code === code);
  if (!country) return code;
  const label = `${country.code} (${country.name})`;
  return country.code === DEFAULT_COUNTRY ? `${label} (default)` : label;
}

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
