import OpenAI from "openai";

/**
 * OpenRouter speaks the OpenAI Chat Completions API, so a single key gives access
 * to any model — GPT, Claude, Gemini, Llama, DeepSeek, ... — by switching the
 * model slug (e.g. `google/gemini-2.5-flash`, `anthropic/claude-sonnet-4.5`).
 */
const baseURL = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";

export const openrouter = new OpenAI({
  // A sentinel keeps boot working without a key; OpenRouter answers 401 until a
  // real key is configured (the SDK throws on an empty apiKey).
  apiKey: process.env.OPENROUTER_API_KEY || "missing-openrouter-api-key",
  baseURL,
  defaultHeaders: {
    // Optional OpenRouter attribution headers; harmless when unset.
    "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://base44.app",
    "X-Title": "Prompt Reasoning Engine",
  },
});

/** True when an OpenRouter key is configured for the process. */
export function isOpenRouterConfigured(): boolean {
  return !!process.env.OPENROUTER_API_KEY;
}
