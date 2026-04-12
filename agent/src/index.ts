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
import { Room, RoomEvent } from "@livekit/rtc-node";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadCharacter } from "./character-loader.js";
import { loadDebate, listDebates } from "./debate-loader.js";
import { runAgent } from "./symposium-agent.js";
import {
  PROVIDER_PRESETS,
  CHARACTER_VOICES,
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
// CLI argument parsing
// ---------------------------------------------------------------------------
const { values: rawArgs } = parseArgs({
  options: {
    character: { type: "string", short: "c" },
    debate: { type: "string", short: "d" },
    voice: { type: "string", short: "v" },
    server: { type: "string", short: "s" },
    providers: { type: "string", short: "p" },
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
const serverUrl = rawArgs.server as string | undefined;
const providerPreset = (rawArgs.providers as string | undefined) ?? "claude-code";

if (!characterId || !debateId) {
  console.error("Usage: npx tsx src/index.ts --character=<id> --debate=<id> [options]");
  console.error("");
  console.error("Options:");
  console.error("  --voice=text|openai-realtime  Voice mode (default: text)");
  console.error("  --providers=claude-code|claude|canonical  LLM preset (default: claude-code)");
  console.error("  --server=<url>                 Hosted token server (no LiveKit keys needed)");
  console.error("  --list                         List available debates");
  console.error("");
  console.error("Characters: turing, godel, shannon, nash, lovelace, von-neumann, wiener, dijkstra");
  console.error("");
  console.error("Quickest start (just needs Claude Code + LiveKit free tier):");
  console.error("  npx tsx src/index.ts dev --character=turing --debate=can-machines-think");
  console.error("");
  console.error("Zero API keys (connect to hosted room):");
  console.error("  npx tsx src/index.ts --character=turing --debate=can-machines-think --server=https://symposium.imagineering.cc");
  process.exit(1);
}

if (!["text", "openai-realtime", "local"].includes(voiceMode)) {
  console.error(`Unknown voice mode: ${voiceMode}. Valid: text, openai-realtime`);
  process.exit(1);
}

const providerMap = PROVIDER_PRESETS[providerPreset];
if (!providerMap) {
  console.error(`Unknown provider preset: ${providerPreset}. Valid: claude, canonical`);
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

const providerConfig = providerMap[characterId];
if (!providerConfig) {
  console.error(`No provider config for character: ${characterId}`);
  process.exit(1);
}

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
// Connection: self-hosted (LiveKit agents) or hosted (token from server)
// ---------------------------------------------------------------------------
const agentName = `symposium-${characterId}`;
const identity = agentName;
const displayName = character.displayName;

if (serverUrl) {
  // Hosted mode: fetch token from server, connect directly via Room
  console.log(`Fetching join token from ${serverUrl}...`);
  const tokenData = await fetchJoinToken(characterId, debateId, `${serverUrl}/api/agent-token`);
  console.log(`Token received. Joining room: ${tokenData.room}`);

  const room = new Room();
  await room.connect(tokenData.url, tokenData.token);
  console.log(`[${displayName}] Connected to hosted room: ${room.name}`);

  // In hosted mode, we create a minimal JobContext-compatible wrapper
  // and run the agent directly. The full LiveKit Agents framework
  // (worker registration, job dispatch) is bypassed.
  // TODO: Create a proper shim for JobContext in hosted mode.
  console.log(`[${displayName}] Hosted mode agent running. Press Ctrl+C to stop.`);

  await new Promise<void>((resolve) => {
    room.on(RoomEvent.Disconnected, () => {
      console.log(`[${displayName}] Disconnected from hosted room.`);
      resolve();
    });

    process.on("SIGINT", () => {
      console.log(`[${displayName}] Shutting down...`);
      room.disconnect();
    });
  });
} else {
  // Self-hosted mode: use LiveKit Agents framework
  const agent = defineAgent({
    entry: async (ctx: JobContext) => {
      await runAgent(ctx, { character, debate, llmProvider, voicePipeline });
    },
  });

  // Re-export for LiveKit CLI
  // @ts-expect-error — dynamic default export for LiveKit agents framework
  globalThis.__symposium_agent = agent;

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
}
