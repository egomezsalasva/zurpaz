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

export function countryFlag(code: string): string {
  const country = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return "";
  const base = 0x1f1e6;
  return String.fromCodePoint(
    base + country.charCodeAt(0) - 65,
    base + country.charCodeAt(1) - 65,
  );
}

export function countryLabel(code: string): string {
  const country = COUNTRIES.find((item) => item.code === code);
  if (!country) return code;
  const flag = countryFlag(country.code);
  const label = `${country.code} (${country.name})`;
  const text = country.code === DEFAULT_COUNTRY ? `${label} (default)` : label;
  return flag ? `${flag} ${text}` : text;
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

/** Best-effort country from prompt wording; falls back to default. */
export function inferPromptCountry(text: string): Country {
  const value = text.toLowerCase();
  if (
    /\b(liechtenstein|liechtensteinische)\b/.test(value) ||
    value.includes("liechtensteinische")
  ) {
    return "LI";
  }
  if (
    /\b(switzerland|swiss|schweizer|schweiz)\b/.test(value) ||
    value.includes("schweizer")
  ) {
    return "CH";
  }
  if (/\b(united kingdom|u\.?k\.?|british|england)\b/.test(value)) {
    return "GB";
  }
  if (/\b(france|french|französisch)\b/.test(value)) {
    return "FR";
  }
  if (/\b(germany|german|deutschland|deutsche)\b/.test(value)) {
    return "DE";
  }
  if (/\b(sweden|swedish|schwedisch)\b/.test(value)) {
    return "SE";
  }
  if (/\b(italy|italian|italienisch)\b/.test(value)) {
    return "IT";
  }
  if (/\b(united states|u\.?s\.?a?\.?|american)\b/.test(value)) {
    return "US";
  }
  return DEFAULT_COUNTRY;
}

export function inferPromptLanguage(text: string): Language {
  const value = text.toLowerCase();
  if (/[äöüß]/.test(value) || /\bfür\b/.test(value)) return "de";
  if (/\b(schweizer|liechtensteinische|deutsche)\b/.test(value)) return "de";
  return "en";
}
