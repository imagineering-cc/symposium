/**
 * LLM Provider interface — abstraction over Claude, GPT-4o, Gemini, Ollama.
 *
 * Each historical figure uses a different backend. This interface lets the
 * agent runtime swap providers without changing the debate logic.
 */

export interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface LLMProvider {
  /** Provider name for logging. */
  readonly name: string;

  /** Generate a complete response from the conversation history. */
  complete(messages: Message[], systemPrompt: string): Promise<string>;
}

/** Configuration for constructing an LLM provider. */
export interface LLMProviderConfig {
  provider: "claude" | "openai" | "gemini" | "ollama";
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

/** Character-to-provider mapping with default models. */
export const CHARACTER_PROVIDERS: Record<string, LLMProviderConfig> = {
  turing:       { provider: "claude",  model: "claude-sonnet-4-20250514" },
  godel:        { provider: "claude",  model: "claude-sonnet-4-20250514" },
  wiener:       { provider: "claude",  model: "claude-sonnet-4-20250514" },
  shannon:      { provider: "openai",  model: "gpt-4o" },
  lovelace:     { provider: "openai",  model: "gpt-4o" },
  nash:         { provider: "gemini",  model: "gemini-2.0-flash" },
  "von-neumann": { provider: "gemini", model: "gemini-2.0-flash" },
  dijkstra:     { provider: "ollama",  model: "llama3.1" },
};

/** TTS voice mapping — each figure gets a distinct voice from OpenAI TTS. */
export const CHARACTER_VOICES: Record<string, string> = {
  turing:       "alloy",
  godel:        "onyx",
  wiener:       "fable",
  shannon:      "echo",
  lovelace:     "nova",
  nash:         "shimmer",
  "von-neumann": "ash",
  dijkstra:     "coral",
};
