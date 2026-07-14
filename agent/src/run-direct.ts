/**
 * Direct runner — bypasses LiveKit Agents framework's worker/subprocess model.
 *
 * The LiveKit Agents worker model spawns subprocesses and pings them for
 * health. When `claude --print` takes >10s, the subprocess gets marked as
 * unresponsive and killed after 60s.
 *
 * This runner connects directly to the room using the LiveKit RTC SDK,
 * avoiding the worker lifecycle entirely. It's the right approach for
 * LLM backends with high latency (Claude Code CLI, Ollama).
 *
 * Usage:
 *   SYMPOSIUM_CHARACTER=turing SYMPOSIUM_DEBATE=can-machines-think npx tsx src/run-direct.ts
 */

import "dotenv/config";
import { Room, RoomEvent, TrackKind, type RemoteParticipant, type RemoteAudioTrack, type RemoteTrackPublication } from "@livekit/rtc-node";
import { AccessToken } from "livekit-server-sdk";
import { loadCharacter } from "./character-loader.js";
import { loadDebate } from "./debate-loader.js";
import { buildSystemPrompt } from "./character-loader.js";
import {
  resolveProviderConfig,
  type LLMProviderConfig,
} from "./providers/types.js";
import { ClaudeCodeProvider } from "./providers/claude-code.js";
import { ClaudeProvider } from "./providers/claude.js";
import { OpenAIProvider } from "./providers/openai.js";
import { GeminiProvider } from "./providers/gemini.js";
import { OllamaProvider } from "./providers/ollama.js";
import type { LLMProvider, Message } from "./providers/types.js";
import { AvatarPublisher } from "./avatar-publisher.js";
import { FloorManager } from "./floor-manager.js";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const characterId = process.env.SYMPOSIUM_CHARACTER;
const debateId = process.env.SYMPOSIUM_DEBATE;
const providerPreset = process.env.SYMPOSIUM_PROVIDERS ?? "claude-code";

if (!characterId || !debateId) {
  console.error("Usage: SYMPOSIUM_CHARACTER=turing SYMPOSIUM_DEBATE=can-machines-think npx tsx src/run-direct.ts");
  process.exit(1);
}

const character = await loadCharacter(characterId);
const debate = await loadDebate(debateId);
// Resolve via the shared resolver: curated preset > file frontmatter > claude-code.
// A character is never "missing" config now — a markdown file alone is enough.
const providerConfig = resolveProviderConfig(characterId, providerPreset, character.frontmatter);

console.log(`\n  The Symposium (Direct Mode)`);
console.log(`  ─────────────────────────────`);
console.log(`  Character:  ${character.displayName}`);
console.log(`  Debate:     ${debate.title}`);
console.log(`  LLM:        ${providerConfig.provider}`);
console.log(`  ─────────────────────────────\n`);

// ---------------------------------------------------------------------------
// Create LLM provider
// ---------------------------------------------------------------------------
function createProvider(config: LLMProviderConfig): LLMProvider {
  switch (config.provider) {
    case "claude-code": return new ClaudeCodeProvider();
    case "claude": return new ClaudeProvider(config.model);
    case "openai": return new OpenAIProvider(config.model);
    case "gemini": return new GeminiProvider(config.model);
    case "ollama": return new OllamaProvider(config.model, config.baseUrl);
    default: throw new Error(`Unknown provider: ${config.provider}`);
  }
}

const llmProvider = createProvider(providerConfig);

// ---------------------------------------------------------------------------
// Generate a token and connect directly
// ---------------------------------------------------------------------------
const identity = `symposium-${characterId}`;
const roomName = process.env.SYMPOSIUM_ROOM ?? "symposium";

// Connect to the room: either self-hosted (local LiveKit creds) or hosted (fetch token from server)
const tokenServer = process.env.SYMPOSIUM_SERVER;
let livekitUrl: string;
let livekitToken: string;

if (tokenServer) {
  // Hosted mode: fetch token from the public token dispenser
  console.log(`[${character.displayName}] Fetching token from ${tokenServer}...`);
  const res = await fetch(`${tokenServer}/api/agent-token?character=${characterId}&debate=${debateId}`);
  if (!res.ok) throw new Error(`Token server error: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { token: string; url: string };
  livekitUrl = data.url;
  livekitToken = data.token;
} else if (process.env.LIVEKIT_API_KEY) {
  // Self-hosted mode: generate token locally
  const token = new AccessToken(
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
    { identity, name: character.displayName },
  );
  token.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });
  livekitUrl = process.env.LIVEKIT_URL!;
  livekitToken = await token.toJwt();
} else {
  // Default: try the public hosted server
  const defaultServer = "https://symposium.imagineering.cc";
  console.log(`[${character.displayName}] No LiveKit creds found — using hosted server at ${defaultServer}`);
  const res = await fetch(`${defaultServer}/api/agent-token?character=${characterId}&debate=${debateId}`);
  if (!res.ok) {
    console.error(`Failed to get token from ${defaultServer}: ${res.status}`);
    console.error("Either set LIVEKIT_* env vars or ensure the hosted server is running.");
    process.exit(1);
  }
  const data = (await res.json()) as { token: string; url: string };
  livekitUrl = data.url;
  livekitToken = data.token;
}

const room = new Room();
await room.connect(livekitUrl, livekitToken);
console.log(`[${character.displayName}] Connected to room: ${room.name}`);

// ---------------------------------------------------------------------------
// Debate state
// ---------------------------------------------------------------------------
const conversationHistory: Message[] = [];
let lastInputTime = 0;
let isResponding = false;
let hasOpened = false;
let starting = false; // serializes maybeOpen() against rapid viewer joins

// Audience-gating: a "viewer" is any non-agent participant (identity not
// prefixed `symposium-`). Direct-mode agents stay in the room permanently,
// but the debate should only run while someone is watching — otherwise we
// burn continuous LLM usage debating to an empty room.
const isAgentIdentity = (id?: string): boolean => !!id && id.startsWith("symposium-");
const hasViewer = (): boolean =>
  Array.from(room.remoteParticipants.values()).some((p) => !isAgentIdentity(p.identity));

const systemPrompt = buildSystemPrompt(character, {
  title: debate.title,
  topic: debate.opening.topic,
  participants: debate.participants,
  phase: "Opening",
});

const floorManager = new FloorManager(characterId);
const avatarPublisher = new AvatarPublisher(characterId);
avatarPublisher.setParticipant(room.localParticipant!);

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// ---------------------------------------------------------------------------
// Listen for transcript messages from other agents
// ---------------------------------------------------------------------------
room.on(RoomEvent.DataReceived, (
  payload: Uint8Array,
  participant?: RemoteParticipant,
  _kind?: unknown,
  topic?: string,
) => {
  if (topic === "transcript" && participant?.identity !== identity) {
    try {
      const msg = JSON.parse(decoder.decode(payload));
      if (msg.text && msg.speaker !== characterId) {
        const text = `${msg.displayName}: ${msg.text}`;
        console.log(`[${character.displayName}] Heard: "${text.substring(0, 100)}${text.length > 100 ? "..." : ""}"`);
        lastInputTime = Date.now();
        conversationHistory.push({ role: "user", content: text });
        while (conversationHistory.length > 30) conversationHistory.shift();
      }
    } catch {}
  }
  if (topic === "debate-control") {
    try {
      floorManager.updateState(JSON.parse(decoder.decode(payload)));
    } catch {}
  }
});

room.on(RoomEvent.ParticipantConnected, (p: RemoteParticipant) => {
  console.log(`[${character.displayName}] Participant joined: ${p.identity}`);
  // Start (or resume) the debate the moment a viewer is watching.
  if (!isAgentIdentity(p.identity)) maybeOpen();
});
room.on(RoomEvent.ParticipantDisconnected, (p: RemoteParticipant) => {
  console.log(`[${character.displayName}] Participant left: ${p.identity}`);
});

// ---------------------------------------------------------------------------
// Speak function — generate response and publish transcript
// ---------------------------------------------------------------------------
async function speak(prompt: Message[]): Promise<void> {
  isResponding = true;
  avatarPublisher.setMood("thinking");
  await avatarPublisher.publish();

  console.log(`[${character.displayName}] Thinking...`);
  const response = await llmProvider.complete(prompt, systemPrompt);
  if (!response?.trim()) {
    isResponding = false;
    return;
  }

  // Strip mood tag if present: [mood:thinking] Text... → Text...
  const raw = response.trim();
  const moodMatch = raw.match(/^\[mood:(\w+)\]\s*/);
  const mood = moodMatch?.[1] as "thinking" | "excited" | "happy" | "neutral" | undefined;
  const text = moodMatch ? raw.slice(moodMatch[0].length) : raw;

  if (!text) { isResponding = false; return; }

  if (mood) avatarPublisher.setMood(mood);
  console.log(`[${character.displayName}] Says: "${text.substring(0, 120)}${text.length > 120 ? "..." : ""}"`);

  // Publish transcript
  floorManager.startSpeaking();
  avatarPublisher.setSpeaking(true);
  await avatarPublisher.publish();

  await room.localParticipant?.publishData(
    encoder.encode(JSON.stringify({
      speaker: characterId,
      displayName: character.displayName,
      text,
      timestamp: Date.now(),
    })),
    { topic: "transcript", reliable: true },
  );

  conversationHistory.push({ role: "assistant", content: text });

  // Simulate speaking duration
  const speakingMs = Math.min(500 + text.length * 30, 5000);
  await new Promise(r => setTimeout(r, speakingMs));

  floorManager.stopSpeaking();
  avatarPublisher.setSpeaking(false);
  await avatarPublisher.publish();
  isResponding = false;
}

// ---------------------------------------------------------------------------
// Opening statement — audience-gated.
//
// Only the addressed figure drives the start/resume. It gives its opening the
// first time a viewer appears; if the debate later stalls while unwatched
// (the room drained and the last turn was ours), it nudges the conversation
// back to life when a viewer returns. The response loop below independently
// pauses whenever there is no audience. Together these delete the
// "debating to an empty room" failure class.
// ---------------------------------------------------------------------------
async function maybeOpen(): Promise<void> {
  if (debate.opening.addressed_to !== characterId) return; // only the opener drives
  if (!hasViewer() || isResponding || starting) return;
  starting = true;
  try {
    if (!hasOpened) {
      hasOpened = true;
      console.log(`[${character.displayName}] Viewer present — opening the debate...`);
      await new Promise((r) => setTimeout(r, 3000));
      await speak([{
        role: "user",
        content: `The moderator has opened the debate: "${debate.opening.topic}" — you are addressed first. Give your opening statement in 2-3 sentences.`,
      }]);
      return;
    }

    // Already opened: resume only if the debate stalled (nobody is mid-turn and
    // the last thing said was ours, so no other agent will respond).
    const last = conversationHistory[conversationHistory.length - 1];
    if (!last || last.role === "assistant") {
      console.log(`[${character.displayName}] Viewer returned — resuming the debate...`);
      await speak(conversationHistory.length
        ? conversationHistory
        : [{ role: "user", content: `Continue the debate on "${debate.opening.topic}".` }]);
    }
  } finally {
    starting = false;
  }
}

// A viewer may already be in the room at connect time.
maybeOpen();

// ---------------------------------------------------------------------------
// Response loop
// ---------------------------------------------------------------------------
const RESPONSE_CHECK_INTERVAL = 3000;
const MIN_PAUSE = 2000;

console.log(`[${character.displayName}] Listening for debate...`);

const responseLoop = setInterval(async () => {
  if (isResponding) return;
  if (!hasViewer()) return; // pause the debate when no one is watching
  if (lastInputTime === 0) return;
  if (Date.now() - lastInputTime < MIN_PAUSE) return;
  if (!floorManager.maySpeak()) return;

  const last = conversationHistory[conversationHistory.length - 1];
  if (!last || last.role === "assistant") return;

  await speak(conversationHistory);
}, RESPONSE_CHECK_INTERVAL);

// Avatar state loop
const avatarLoop = setInterval(() => avatarPublisher.publish(), 67);

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------
process.on("SIGINT", () => {
  console.log(`\n[${character.displayName}] Shutting down...`);
  clearInterval(responseLoop);
  clearInterval(avatarLoop);
  room.disconnect();
  process.exit(0);
});

process.on("SIGTERM", () => {
  clearInterval(responseLoop);
  clearInterval(avatarLoop);
  room.disconnect();
  process.exit(0);
});

// Keep alive
await new Promise<void>(resolve => {
  room.on(RoomEvent.Disconnected, () => resolve());
});
