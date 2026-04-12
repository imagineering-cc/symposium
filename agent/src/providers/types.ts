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
  provider: "claude-code" | "claude" | "openai" | "gemini" | "ollama";
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

/**
 * Character-to-provider mapping.
 *
 * "Canonical" assigns each figure to a different AI backend for
 * cross-architecture reasoning. "Claude-only" uses Claude for everyone
 * so participants only need an Anthropic API key.
 *
 * Set via --provider-mode=canonical|claude (default: claude).
 */
/**
 * Provider presets.
 *
 * "claude-code": Uses Claude Code CLI — zero API keys, just your Max subscription.
 * "claude": Uses Anthropic API directly — needs ANTHROPIC_API_KEY.
 * "canonical": Each figure uses a different AI backend — needs multiple API keys.
 */
export const PROVIDER_PRESETS: Record<string, Record<string, LLMProviderConfig>> = {
  /** Uses Claude Code CLI — ZERO API keys needed. Just have Claude Code installed. */
  "claude-code": {
    turing:        { provider: "claude-code" },
    godel:         { provider: "claude-code" },
    wiener:        { provider: "claude-code" },
    shannon:       { provider: "claude-code" },
    lovelace:      { provider: "claude-code" },
    nash:          { provider: "claude-code" },
    "von-neumann": { provider: "claude-code" },
    dijkstra:      { provider: "claude-code" },
  },
  /** Everyone uses Claude API — only ANTHROPIC_API_KEY needed. */
  claude: {
    turing:        { provider: "claude", model: "claude-sonnet-4-20250514" },
    godel:         { provider: "claude", model: "claude-sonnet-4-20250514" },
    wiener:        { provider: "claude", model: "claude-sonnet-4-20250514" },
    shannon:       { provider: "claude", model: "claude-sonnet-4-20250514" },
    lovelace:      { provider: "claude", model: "claude-sonnet-4-20250514" },
    nash:          { provider: "claude", model: "claude-sonnet-4-20250514" },
    "von-neumann": { provider: "claude", model: "claude-sonnet-4-20250514" },
    dijkstra:      { provider: "claude", model: "claude-sonnet-4-20250514" },
  },
  /** Each figure uses a different AI backend for cross-architecture reasoning. */
  canonical: {
    turing:        { provider: "claude",  model: "claude-sonnet-4-20250514" },
    godel:         { provider: "claude",  model: "claude-sonnet-4-20250514" },
    wiener:        { provider: "claude",  model: "claude-sonnet-4-20250514" },
    shannon:       { provider: "openai",  model: "gpt-4o" },
    lovelace:      { provider: "openai",  model: "gpt-4o" },
    nash:          { provider: "gemini",  model: "gemini-2.0-flash" },
    "von-neumann": { provider: "gemini",  model: "gemini-2.0-flash" },
    dijkstra:      { provider: "ollama",  model: "llama3.1" },
  },
};

/** Default provider mapping — Claude Code CLI, zero keys. */
export const CHARACTER_PROVIDERS: Record<string, LLMProviderConfig> = PROVIDER_PRESETS["claude-code"];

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
