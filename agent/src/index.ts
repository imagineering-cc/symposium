/**
 * Symposium Agent — CLI entry point.
 *
 * Usage:
 *   npx tsx src/index.ts --character=turing --debate=can-machines-think
 *   npx tsx src/index.ts --character=turing --debate=can-machines-think --voice=text
 *   npx tsx src/index.ts dev --character=godel --debate=can-machines-think
 *
 * Voice modes:
 *   --voice=openai-realtime  Full voice (requires OPENAI_API_KEY) [default]
 *   --voice=text             Text-only, zero voice API keys needed
 *   --voice=local            Local STT+TTS (future)
 *
 * Each invocation runs ONE historical figure. Launch multiple processes
 * (on the same or different machines) for a full debate.
 */

import "dotenv/config";
import { WorkerOptions, cli, defineAgent, type JobContext } from "@livekit/agents";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadCharacter } from "./character-loader.js";
import { loadDebate, listDebates } from "./debate-loader.js";
import { runAgent } from "./symposium-agent.js";
import {
  CHARACTER_PROVIDERS,
  CHARACTER_VOICES,
  type LLMProviderConfig,
} from "./providers/types.js";
import { ClaudeProvider } from "./providers/claude.js";
import { OpenAIProvider } from "./providers/openai.js";
import { GeminiProvider } from "./providers/gemini.js";
import { OllamaProvider } from "./providers/ollama.js";
import type { LLMProvider } from "./providers/types.js";
import type { VoicePipeline, VoiceMode } from "./voice/types.js";
import { TextPipeline } from "./voice/text-pipeline.js";
import { RealtimePipeline } from "./voice/realtime-pipeline.js";

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------
const { values: rawArgs } = parseArgs({
  options: {
    character: { type: "string", short: "c" },
    debate: { type: "string", short: "d" },
    voice: { type: "string", short: "v" },
    list: { type: "boolean", short: "l" },
  },
  strict: false,
  allowPositionals: true,
});

if (rawArgs.list) {
  const debates = await listDebates();
  console.log("Available debates:");
  for (const d of debates) console.log(`  - ${d}`);
  process.exit(0);
}

const characterId = rawArgs.character as string | undefined;
const debateId = rawArgs.debate as string | undefined;
const voiceMode = (rawArgs.voice as VoiceMode | undefined) ?? "text";

if (!characterId || !debateId) {
  console.error("Usage: npx tsx src/index.ts --character=<id> --debate=<id> [--voice=text|openai-realtime]");
  console.error("       npx tsx src/index.ts --list");
  console.error("\nCharacters: turing, godel, shannon, nash, lovelace, von-neumann, wiener, dijkstra");
  console.error("\nVoice modes:");
  console.error("  text             Text-only, no voice API keys needed (default)");
  console.error("  openai-realtime  Full voice via OpenAI Realtime API");
  process.exit(1);
}

if (!["text", "openai-realtime", "local"].includes(voiceMode)) {
  console.error(`Unknown voice mode: ${voiceMode}`);
  console.error("Valid modes: text, openai-realtime, local");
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

const providerName = CHARACTER_PROVIDERS[characterId]?.provider ?? "unknown";

console.log(`\n  The Symposium`);
console.log(`  ─────────────────────────────`);
console.log(`  Character:  ${character.displayName}`);
console.log(`  Debate:     ${debate.title}`);
console.log(`  LLM:        ${providerName}`);
console.log(`  Voice:      ${voiceMode}`);
console.log(`  ─────────────────────────────\n`);

// ---------------------------------------------------------------------------
// Create LLM provider
// ---------------------------------------------------------------------------
function createProvider(config: LLMProviderConfig): LLMProvider {
  switch (config.provider) {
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

const providerConfig = CHARACTER_PROVIDERS[characterId];
if (!providerConfig) {
  console.error(`No provider config for character: ${characterId}`);
  process.exit(1);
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
        voice: CHARACTER_VOICES[characterId!] ?? "alloy",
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
// LiveKit agent definition
// ---------------------------------------------------------------------------
const agentName = `symposium-${characterId}`;
const identity = agentName;
const displayName = character.displayName;

export default defineAgent({
  entry: async (ctx: JobContext) => {
    await runAgent(ctx, { character, debate, llmProvider, voicePipeline });
  },
});

// Run the agent when executed directly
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
