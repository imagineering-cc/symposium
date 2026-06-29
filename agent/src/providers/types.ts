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
 * Optional per-character config declared in the character markdown's YAML
 * frontmatter. Lets a new figure be added by authoring a single markdown file
 * — no edits to the maps below. All fields optional; absence falls back to the
 * zero-key defaults in the resolvers.
 */
export interface CharacterFrontmatter {
  /** OpenAI TTS voice (alloy, echo, fable, onyx, nova, shimmer, ash, ballad, coral, sage, verse). */
  voice?: string;
  /** ElevenLabs voice ID for the premium voice path (consumed once that path lands). */
  elevenVoice?: string;
  /** LLM provider override. Defaults to claude-code (zero API keys) when absent. */
  provider?: LLMProviderConfig["provider"];
  /** Model override for the chosen provider. */
  model?: string;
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
    // Characters absent here (e.g. the climate cast) resolve via frontmatter +
    // the claude-code default in resolveProviderConfig() — proof that a new
    // figure is just a markdown file. Add an entry only to pin a character to a
    // specific backend under a named preset.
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
  // Characters absent here resolve their voice from file frontmatter (self-serve).
};

// ---------------------------------------------------------------------------
// Resolvers — the single door for character runtime config.
//
// Precedence: explicit preset/map entry > character frontmatter > zero-key
// default. run-direct.ts and index.ts both go through these so they can't
// drift, and a brand-new character needs only a markdown file.
// ---------------------------------------------------------------------------

/** Zero-key default provider: Claude Code CLI (just a Max subscription). */
export const DEFAULT_PROVIDER: LLMProviderConfig = { provider: "claude-code" };
const DEFAULT_VOICE = "alloy";

/**
 * Resolve a character's LLM provider config.
 * Precedence: curated preset entry > frontmatter `provider` > claude-code.
 */
export function resolveProviderConfig(
  characterId: string,
  preset: string,
  frontmatter?: CharacterFrontmatter,
): LLMProviderConfig {
  const fromPreset = PROVIDER_PRESETS[preset]?.[characterId];
  if (fromPreset) return fromPreset;
  if (frontmatter?.provider) {
    return { provider: frontmatter.provider, model: frontmatter.model };
  }
  return DEFAULT_PROVIDER;
}

/** Resolve a character's OpenAI TTS voice. Precedence: map > frontmatter > default. */
export function resolveVoice(characterId: string, frontmatter?: CharacterFrontmatter): string {
  return CHARACTER_VOICES[characterId] ?? frontmatter?.voice ?? DEFAULT_VOICE;
}
