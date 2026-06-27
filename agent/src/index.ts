/**
 * Symposium Agent — CLI entry point.
 *
 * Usage:
 *   # Self-hosted (you provide LiveKit credentials):
 *   npx tsx src/index.ts dev --character=turing --debate=can-machines-think
 *
 *   # Hosted (token from server, no LiveKit keys needed):
 *   npx tsx src/index.ts --character=turing --debate=can-machines-think --server=https://symposium.imagineering.cc
 *
 * Voice modes:
 *   --voice=text             Text-only, zero voice API keys needed [default]
 *   --voice=openai-realtime  Full voice (requires OPENAI_API_KEY)
 *
 * Provider modes:
 *   --providers=claude       Everyone uses Claude (default, only ANTHROPIC_API_KEY needed)
 *   --providers=canonical    Each figure uses a different AI backend
 *
 * Connection modes:
 *   (default)                Uses LIVEKIT_* env vars (self-hosted)
 *   --server=<url>           Fetches token from hosted dispenser (no LiveKit keys needed)
 *
 * Each invocation runs ONE historical figure. Launch multiple processes
 * (on the same or different machines) for a full debate.
 */

import "dotenv/config";
import { WorkerOptions, cli, defineAgent, type JobContext } from "@livekit/agents";
import { fileURLToPath } from "node:url";
import { loadCharacter } from "./character-loader.js";
import { loadDebate, listDebates } from "./debate-loader.js";
import { runAgent } from "./symposium-agent.js";
import {
  PROVIDER_PRESETS,
  resolveProviderConfig,
  resolveVoice,
  type LLMProviderConfig,
} from "./providers/types.js";
import { ClaudeCodeProvider } from "./providers/claude-code.js";
import { ClaudeProvider } from "./providers/claude.js";
import { OpenAIProvider } from "./providers/openai.js";
import { GeminiProvider } from "./providers/gemini.js";
import { OllamaProvider } from "./providers/ollama.js";
import type { LLMProvider } from "./providers/types.js";
import type { VoicePipeline, VoiceMode } from "./voice/types.js";
import { TextPipeline } from "./voice/text-pipeline.js";
import { RealtimePipeline } from "./voice/realtime-pipeline.js";
import { fetchJoinToken } from "./token-client.js";

// ---------------------------------------------------------------------------
// Configuration via environment variables
//
// LiveKit's `cli.runApp` owns process.argv when using `dev`, so we use
// environment variables for all Symposium-specific config. This also
// makes it easier to configure via .env files and launch scripts.
// ---------------------------------------------------------------------------
const characterId = process.env.SYMPOSIUM_CHARACTER;
const debateId = process.env.SYMPOSIUM_DEBATE;
const voiceMode = (process.env.SYMPOSIUM_VOICE as VoiceMode | undefined) ?? "text";
const serverUrl = process.env.SYMPOSIUM_SERVER;
const providerPreset = process.env.SYMPOSIUM_PROVIDERS ?? "claude-code";

if (!characterId || !debateId) {
  console.error("Set SYMPOSIUM_CHARACTER and SYMPOSIUM_DEBATE environment variables.");
  console.error("");
  console.error("  SYMPOSIUM_CHARACTER=turing SYMPOSIUM_DEBATE=can-machines-think npx tsx src/index.ts dev");
  console.error("");
  console.error("Or use the launch script:");
  console.error("  ./scripts/launch-agent.sh turing can-machines-think");
  console.error("");
  console.error("Environment variables:");
  console.error("  SYMPOSIUM_CHARACTER    turing|godel|shannon|nash|lovelace|von-neumann|wiener|dijkstra");
  console.error("  SYMPOSIUM_DEBATE       can-machines-think|information-vs-meaning|cooperation-vs-competition");
  console.error("  SYMPOSIUM_VOICE        text (default) | openai-realtime");
  console.error("  SYMPOSIUM_PROVIDERS    claude-code (default) | claude | canonical");
  console.error("  SYMPOSIUM_SERVER       URL of hosted token dispenser (no LiveKit keys needed)");
  process.exit(1);
}

if (!["text", "openai-realtime", "local"].includes(voiceMode)) {
  console.error(`Unknown voice mode: ${voiceMode}. Valid: text, openai-realtime`);
  process.exit(1);
}

const providerMap = PROVIDER_PRESETS[providerPreset];
if (!providerMap) {
  console.error(`Unknown provider preset: ${providerPreset}. Valid: claude-code, claude, canonical`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Load character and debate config
// ---------------------------------------------------------------------------
const character = await loadCharacter(characterId);
const debate = await loadDebate(debateId);

if (!debate.participants.includes(characterId)) {
  console.error(
    `Character "${characterId}" is not a participant in debate "${debateId}".`,
  );
  console.error(`Participants: ${debate.participants.join(", ")}`);
  process.exit(1);
}

// Resolve via the shared resolver: curated preset > file frontmatter > claude-code.
// A character with just a markdown file (no map entry) resolves to the zero-key default.
const providerConfig = resolveProviderConfig(characterId, providerPreset, character.frontmatter);

console.log(`\n  The Symposium`);
console.log(`  ─────────────────────────────`);
console.log(`  Character:  ${character.displayName}`);
console.log(`  Debate:     ${debate.title}`);
console.log(`  LLM:        ${providerConfig.provider} (${providerPreset} preset)`);
console.log(`  Voice:      ${voiceMode}`);
console.log(`  Connect:    ${serverUrl ? `hosted (${serverUrl})` : "self-hosted"}`);
console.log(`  ─────────────────────────────\n`);

// ---------------------------------------------------------------------------
// Create LLM provider
// ---------------------------------------------------------------------------
function createProvider(config: LLMProviderConfig): LLMProvider {
  switch (config.provider) {
    case "claude-code":
      return new ClaudeCodeProvider();
    case "claude":
      return new ClaudeProvider(config.model);
    case "openai":
      return new OpenAIProvider(config.model);
    case "gemini":
      return new GeminiProvider(config.model);
    case "ollama":
      return new OllamaProvider(config.model, config.baseUrl);
    default:
      throw new Error(`Unknown provider: ${config.provider}`);
  }
}

const llmProvider = createProvider(providerConfig);

// ---------------------------------------------------------------------------
// Create voice pipeline
// ---------------------------------------------------------------------------
function createVoicePipeline(mode: VoiceMode): VoicePipeline {
  switch (mode) {
    case "text":
      return new TextPipeline(characterId!, character.displayName);

    case "openai-realtime": {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        console.error("OPENAI_API_KEY is required for openai-realtime voice mode.");
        console.error("Use --voice=text for text-only mode (no API key needed).");
        process.exit(1);
      }
      return new RealtimePipeline({
        apiKey,
        voice: resolveVoice(characterId!, character.frontmatter),
        characterDisplayName: character.displayName,
      });
    }

    case "local":
      console.error("Local voice mode is not yet implemented.");
      console.error("Use --voice=text for now, or --voice=openai-realtime with an API key.");
      process.exit(1);

    default:
      throw new Error(`Unknown voice mode: ${mode}`);
  }
}

const voicePipeline = createVoicePipeline(voiceMode);

// ---------------------------------------------------------------------------
// Connection: self-hosted (LiveKit agents) or hosted (token from server)
// ---------------------------------------------------------------------------
const agentName = `symposium-${characterId}`;
const identity = agentName;
const displayName = character.displayName;

// ---------------------------------------------------------------------------
// Agent definition — must be the default export for LiveKit worker subprocess
// ---------------------------------------------------------------------------
export default defineAgent({
  entry: async (ctx: JobContext) => {
    await runAgent(ctx, { character, debate, llmProvider, voicePipeline });
  },
});

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.on("SIGTERM", () => {
    console.log(`[${displayName}] SIGTERM received, shutting down...`);
    process.exit(0);
  });

  process.on("SIGINT", () => {
    console.log(`[${displayName}] SIGINT received, shutting down...`);
    process.exit(0);
  });

  cli.runApp(
    new WorkerOptions({
      agent: fileURLToPath(import.meta.url),
      agentName,
      requestFunc: async (req) => {
        await req.accept(displayName, identity);
      },
    }),
  );
}
