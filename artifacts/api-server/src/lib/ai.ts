import { openrouter } from "@workspace/integrations-openrouter-ai";

/**
 * Default model slug (OpenRouter namespaces every model by vendor).
 * Gemini stays the default because it is cheap, fast and strong at prompt work.
 */
export const DEFAULT_MODEL = "google/gemini-2.5-flash";

/**
 * OpenRouter model slugs are namespaced by vendor (`vendor/model`). A stored
 * value without a vendor prefix is a leftover from the single-provider setup
 * and would not resolve, so fall back to the default.
 */
export function normalizeModel(stored: string | null | undefined): string {
  return stored && stored.includes("/") ? stored : DEFAULT_MODEL;
}

/**
 * Streams a single system+user turn through OpenRouter and hands each text delta
 * to `onChunk`. Every provider (OpenAI, Anthropic, Google, ...) is reached with
 * the same OpenAI-compatible call, so no per-vendor branching is needed.
 */
export async function streamChatCompletion(
  model: string,
  system: string,
  user: string,
  onChunk: (text: string) => void,
): Promise<void> {
  const stream = await openrouter.chat.completions.create({
    model,
    max_tokens: 8192,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    stream: true,
  });

  for await (const chunk of stream) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) onChunk(text);
  }
}
