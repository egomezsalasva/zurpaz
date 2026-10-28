export const CHATGPT_MODEL = "gpt-5.6-luna";
export const PERPLEXITY_MODEL = "perplexity/sonar";
export const GEMINI_MODEL = "gemini-3.8-flash";

export const ENGINE_MODELS = [
  { label: "ChatGPT", model: CHATGPT_MODEL },
  { label: "Perplexity", model: PERPLEXITY_MODEL },
  { label: "Gemini", model: GEMINI_MODEL },
] as const;
