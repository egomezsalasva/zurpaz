import type { Engine } from "@/lib/runs/run-fields";

export const CHATGPT_MODEL = "gpt-5.6-luna";
export const PERPLEXITY_MODEL = "perplexity/sonar";
export const GEMINI_MODEL = "gemini-3.8-flash";

export const ENGINE_LOGOS: Record<Engine, string> = {
  chatgpt: "/brands/openai.svg",
  perplexity: "/brands/perplexity.svg",
  gemini: "/brands/gemini.svg",
};

export const ENGINE_MODELS = [
  { engine: "chatgpt" as const, label: "ChatGPT", model: CHATGPT_MODEL },
  {
    engine: "perplexity" as const,
    label: "Perplexity",
    model: PERPLEXITY_MODEL,
  },
  { engine: "gemini" as const, label: "Gemini", model: GEMINI_MODEL },
];
