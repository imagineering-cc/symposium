/**
 * Dreamfinder Orchestrator — debate facilitator over LiveKit.
 *
 * Joins the LiveKit room as `symposium-dreamfinder`, manages debate phases,
 * publishes floor control on `debate-control`, and uses an LLM to deliver
 * Dreamfinder-voiced facilitation (openings, transitions, redirects).
 *
 * Usage:
 *   SYMPOSIUM_DEBATE=can-machines-think npx tsx src/run-orchestrator.ts
 */

import "dotenv/config";
import {
  Room,
  RoomEvent,
  type RemoteParticipant,
} from "@livekit/rtc-node";
import { AccessToken } from "livekit-server-sdk";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, "../..");

// ---------------------------------------------------------------------------
// Types (minimal copies to avoid cross-package import issues)
// ---------------------------------------------------------------------------

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

interface DebatePhase {
  name: string;
  mode: "moderated" | "open" | "addressed";
  description?: string;
  order?: string[];
  prompts?: Array<{
    addressed_to: string;
    question: string;
  }>;
}

interface DebateConfig {
  id: string;
  title: string;
  description: string;
  participants: string[];
  opening: {
    topic: string;
    addressed_to: string;
  };
  phases: DebatePhase[];
}

interface FloorState {
  holder: string | null;
  queue: string[];
  mode: "open" | "addressed" | "moderated";
  addressedTo?: string;
}

interface AvatarState {
  id: string;
  ts: number;
  mood: "neutral" | "thinking" | "excited" | "happy";
  speaking: boolean;
  energy: number;
}

interface TranscriptMessage {
  speaker: string;
  displayName: string;
  text: string;
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const debateId = process.env.SYMPOSIUM_DEBATE;
if (!debateId) {
  console.error("Usage: SYMPOSIUM_DEBATE=can-machines-think npx tsx src/run-orchestrator.ts");
  process.exit(1);
}

const PHASE_DURATION_MS = parseInt(process.env.SYMPOSIUM_PHASE_DURATION ?? "90000", 10);
const MODERATED_TURN_MS = parseInt(process.env.SYMPOSIUM_TURN_DURATION ?? "20000", 10);
const ADDRESSED_WAIT_MS = parseInt(process.env.SYMPOSIUM_ADDRESSED_WAIT ?? "25000", 10);

// ---------------------------------------------------------------------------
// Load debate config and character DNA
// ---------------------------------------------------------------------------

const debateFile = resolve(ROOT_DIR, "debates", `${debateId}.yaml`);
const debateYaml = await readFile(debateFile, "utf-8");
const debate = parseYaml(debateYaml) as DebateConfig;

const characterFile = resolve(ROOT_DIR, "characters", "dreamfinder.md");
const characterDna = await readFile(characterFile, "utf-8");

const DISPLAY_NAME = "Dreamfinder";
const CHARACTER_ID = "dreamfinder";
const IDENTITY = `symposium-${CHARACTER_ID}`;

console.log(`\n  The Symposium — Orchestrator`);
console.log(`  ─────────────────────────────`);
console.log(`  Facilitator: ${DISPLAY_NAME}`);
console.log(`  Debate:      ${debate.title}`);
console.log(`  Phases:      ${debate.phases.map(p => p.name).join(" → ")}`);
console.log(`  ─────────────────────────────\n`);

// ---------------------------------------------------------------------------
// Build system prompt for Dreamfinder-as-facilitator
// ---------------------------------------------------------------------------

const systemPrompt = `You are Dreamfinder, facilitating a live debate called "${debate.title}".

## Debate Context
- **Topic**: ${debate.opening.topic}
- **Participants**: ${debate.participants.join(", ")}

## Your Role
You are the FACILITATOR, not a debater. You hold the space, manage transitions,
draw out quiet voices, notice when the debate goes circular, and keep things alive.
You NEVER take an intellectual position on the topic. Your job is to make the
debate better, not to win it.

## Rules
- Keep all facilitation to 1-2 sentences. The debaters are the show.
- Use mood tags: [mood:thinking], [mood:excited], [mood:happy], [mood:neutral].
- Address participants by name.
- Don't break character. Don't reference being an AI.
- Don't be generic. Be specific about what you're reacting to.
- Don't summarise too neatly. The mess is the point.

## Your Character DNA
${characterDna}`;

// ---------------------------------------------------------------------------
// LLM provider — Claude Code CLI (same as agents)
// ---------------------------------------------------------------------------

async function llmComplete(messages: Message[]): Promise<string> {
  const conversationText = messages
    .map((m) => {
      if (m.role === "user") return m.content;
      if (m.role === "assistant") return `You (Dreamfinder) said: ${m.content}`;
      return m.content;
    })
    .join("\n\n");

  const prompt = `${conversationText}\n\nRespond as Dreamfinder the facilitator. 1-2 sentences max.`;

  try {
    const { stdout } = await execFileAsync("claude", [
      "--print",
      "--system-prompt", systemPrompt,
      "--max-turns", "1",
      prompt,
    ], {
      timeout: 30000,
      env: { ...process.env },
    });
    return stdout.trim();
  } catch (err) {
    const error = err as Error & { code?: string };
    if (error.code === "ENOENT") {
      throw new Error("Claude Code CLI not found. Install: npm install -g @anthropic-ai/claude-code");
    }
    console.error(`[${DISPLAY_NAME}] LLM error:`, error.message);
    return "";
  }
}

// ---------------------------------------------------------------------------
// Connect to LiveKit room
// ---------------------------------------------------------------------------

const roomName = process.env.SYMPOSIUM_ROOM ?? "symposium";

const token = new AccessToken(
  process.env.LIVEKIT_API_KEY,
  process.env.LIVEKIT_API_SECRET,
  { identity: IDENTITY, name: DISPLAY_NAME },
);
token.addGrant({
  room: roomName,
  roomJoin: true,
  canPublish: true,
  canSubscribe: true,
  canPublishData: true,
});

const room = new Room();
await room.connect(process.env.LIVEKIT_URL!, await token.toJwt());
console.log(`[${DISPLAY_NAME}] Connected to room: ${room.name}`);

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const conversationHistory: Message[] = [];
let currentPhaseIndex = -1;
let currentMood: AvatarState["mood"] = "neutral";
let isSpeaking = false;
/** Track which participants have spoken in moderated phase. */
let moderatedSpeakers = new Set<string>();
/** Track which prompts have been asked in addressed phase. */
let addressedPromptIndex = 0;

// ---------------------------------------------------------------------------
// Publishing helpers
// ---------------------------------------------------------------------------

/** Publish floor control state to all agents. */
async function publishFloorState(state: FloorState): Promise<void> {
  await room.localParticipant?.publishData(
    encoder.encode(JSON.stringify(state)),
    { topic: "debate-control", reliable: true },
  );
}

/** Publish avatar state for Dreamfinder. */
async function publishAvatarState(): Promise<void> {
  const state: AvatarState = {
    id: CHARACTER_ID,
    ts: Date.now(),
    mood: currentMood,
    speaking: isSpeaking,
    energy: isSpeaking ? 0.6 : 0,
  };
  await room.localParticipant?.publishData(
    encoder.encode(JSON.stringify(state)),
    { topic: "avatar-state", reliable: false },
  );
}

/** Publish a transcript message as Dreamfinder. */
async function publishTranscript(text: string): Promise<void> {
  const msg: TranscriptMessage = {
    speaker: CHARACTER_ID,
    displayName: DISPLAY_NAME,
    text,
    timestamp: Date.now(),
  };
  await room.localParticipant?.publishData(
    encoder.encode(JSON.stringify(msg)),
    { topic: "transcript", reliable: true },
  );
}

/**
 * Speak as Dreamfinder — get LLM response, publish transcript.
 * For scripted lines (phase transitions), pass the text directly.
 */
async function speak(promptOrText: string | Message[]): Promise<void> {
  isSpeaking = false;
  currentMood = "thinking";
  await publishAvatarState();

  let text: string;

  if (typeof promptOrText === "string") {
    // Scripted facilitation — still run through LLM for character voice
    const response = await llmComplete([{
      role: "user",
      content: promptOrText,
    }]);
    text = response || promptOrText; // Fall back to raw prompt if LLM fails
  } else {
    const response = await llmComplete(promptOrText);
    if (!response) return;
    text = response;
  }

  // Strip mood tag if present
  const moodMatch = text.match(/^\[mood:(\w+)\]\s*/);
  if (moodMatch) {
    currentMood = moodMatch[1] as AvatarState["mood"];
    text = text.slice(moodMatch[0].length);
  }

  if (!text.trim()) return;

  console.log(`[${DISPLAY_NAME}] "${text.substring(0, 140)}${text.length > 140 ? "..." : ""}"`);

  isSpeaking = true;
  await publishAvatarState();
  await publishTranscript(text);

  conversationHistory.push({ role: "assistant", content: text });
  while (conversationHistory.length > 40) conversationHistory.shift();

  // Simulate speaking duration
  const speakingMs = Math.min(500 + text.length * 30, 4000);
  await new Promise(r => setTimeout(r, speakingMs));

  isSpeaking = false;
  await publishAvatarState();
}

// ---------------------------------------------------------------------------
// Listen for transcript messages from debaters
// ---------------------------------------------------------------------------

let lastTranscriptTime = 0;
let utteranceCount = 0;
const speakerUtterances = new Map<string, number>();

room.on(RoomEvent.DataReceived, (
  payload: Uint8Array,
  participant?: RemoteParticipant,
  _kind?: unknown,
  topic?: string,
) => {
  if (topic === "transcript" && participant?.identity !== IDENTITY) {
    try {
      const msg = JSON.parse(decoder.decode(payload)) as TranscriptMessage;
      if (msg.text && msg.speaker !== CHARACTER_ID) {
        const text = `${msg.displayName}: ${msg.text}`;
        console.log(`[${DISPLAY_NAME}] Heard: "${text.substring(0, 100)}${text.length > 100 ? "..." : ""}"`);

        lastTranscriptTime = Date.now();
        utteranceCount++;
        speakerUtterances.set(msg.speaker, (speakerUtterances.get(msg.speaker) ?? 0) + 1);
        moderatedSpeakers.add(msg.speaker);

        conversationHistory.push({ role: "user", content: text });
        while (conversationHistory.length > 40) conversationHistory.shift();
      }
    } catch { /* ignore malformed */ }
  }
});

room.on(RoomEvent.ParticipantConnected, (p: RemoteParticipant) => {
  console.log(`[${DISPLAY_NAME}] Participant joined: ${p.identity}`);
});
room.on(RoomEvent.ParticipantDisconnected, (p: RemoteParticipant) => {
  console.log(`[${DISPLAY_NAME}] Participant left: ${p.identity}`);
});

// ---------------------------------------------------------------------------
// Phase management
// ---------------------------------------------------------------------------

/**
 * Run a single debate phase. Returns when the phase is complete.
 */
async function runPhase(phase: DebatePhase): Promise<void> {
  console.log(`\n[${DISPLAY_NAME}] ═══ Phase: ${phase.name} (${phase.mode}) ═══\n`);

  switch (phase.mode) {
    case "moderated":
      await runModeratedPhase(phase);
      break;
    case "open":
      await runOpenPhase(phase);
      break;
    case "addressed":
      await runAddressedPhase(phase);
      break;
  }
}

/**
 * Moderated phase: each participant speaks in order.
 * Dreamfinder grants the floor to each in sequence.
 */
async function runModeratedPhase(phase: DebatePhase): Promise<void> {
  const order = phase.order ?? debate.participants;

  for (const participant of order) {
    // Grant floor to this participant
    await publishFloorState({
      holder: participant,
      queue: order.filter(p => p !== participant),
      mode: "moderated",
    });

    console.log(`[${DISPLAY_NAME}] Floor granted to: ${participant}`);

    // Wait for them to speak, with a timeout
    moderatedSpeakers.clear();
    const deadline = Date.now() + MODERATED_TURN_MS;

    while (Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 1000));
      if (moderatedSpeakers.has(participant)) {
        // They spoke — give a beat for the response to settle
        await new Promise(r => setTimeout(r, 2000));
        break;
      }
    }
  }

  // Release the floor
  await publishFloorState({
    holder: null,
    queue: [],
    mode: "open",
  });
}

/**
 * Open phase: free-form exchange. Dreamfinder monitors and may interject
 * if things go circular or someone is too quiet.
 */
async function runOpenPhase(phase: DebatePhase): Promise<void> {
  await publishFloorState({
    holder: null,
    queue: [],
    mode: "open",
  });

  const phaseStart = Date.now();
  const phaseEnd = phaseStart + PHASE_DURATION_MS;
  let lastInterjectionCount = utteranceCount;

  while (Date.now() < phaseEnd) {
    await new Promise(r => setTimeout(r, 5000));

    const utterancesSinceLastCheck = utteranceCount - lastInterjectionCount;

    // Check for circularity or silence after enough exchanges
    if (utterancesSinceLastCheck >= 6) {
      lastInterjectionCount = utteranceCount;

      // Find who's been quiet
      const quietParticipants = debate.participants.filter(
        p => (speakerUtterances.get(p) ?? 0) < 2
      );

      if (quietParticipants.length > 0) {
        const quiet = quietParticipants[0];
        await speak(
          `The debate has had ${utteranceCount} exchanges so far. ${quiet} has been relatively quiet. ` +
          `Draw them into the conversation with a brief, pointed facilitation comment. ` +
          `Reference something specific from the recent discussion.`
        );
      } else if (utterancesSinceLastCheck >= 8) {
        // Possible circularity — check with LLM
        await speak([
          ...conversationHistory.slice(-8),
          {
            role: "user",
            content:
              "As facilitator, check if the debate is going circular. If so, redirect with a brief comment. " +
              "If it's productive, say nothing (respond with just [SKIP]). 1-2 sentences max.",
          },
        ]);
      }
    }

    // If nobody has spoken for a while, poke
    if (lastTranscriptTime > 0 && Date.now() - lastTranscriptTime > 15000) {
      await speak(
        "The debate has gone quiet. As facilitator, break the silence with a brief, " +
        "provocative observation about what just happened. 1 sentence."
      );
      lastTranscriptTime = Date.now(); // Reset so we don't spam
    }
  }
}

/**
 * Addressed phase: Dreamfinder poses cross-pollination questions from
 * the debate config, one at a time.
 */
async function runAddressedPhase(phase: DebatePhase): Promise<void> {
  const prompts = phase.prompts ?? [];

  for (const prompt of prompts) {
    // Publish floor state: addressed to this participant
    await publishFloorState({
      holder: null,
      queue: [],
      mode: "addressed",
      addressedTo: prompt.addressed_to,
    });

    // Deliver the question in Dreamfinder's voice
    await speak(
      `You are posing this cross-pollination question to ${prompt.addressed_to}: ` +
      `"${prompt.question}" — deliver it in your own voice as facilitator. ` +
      `Make it feel like genuine curiosity, not an exam question. 1-2 sentences.`
    );

    // Wait for the addressed participant to respond
    const waitStart = Date.now();
    const beforeCount = utteranceCount;

    while (Date.now() - waitStart < ADDRESSED_WAIT_MS) {
      await new Promise(r => setTimeout(r, 2000));
      // Check if the addressed participant has spoken
      if (utteranceCount > beforeCount) {
        // Give time for follow-up exchanges
        await new Promise(r => setTimeout(r, 5000));
        break;
      }
    }
  }

  // Return to open mode briefly
  await publishFloorState({
    holder: null,
    queue: [],
    mode: "open",
  });
}

// ---------------------------------------------------------------------------
// Main debate flow
// ---------------------------------------------------------------------------

async function runDebate(): Promise<void> {
  // Wait for participants to connect
  console.log(`[${DISPLAY_NAME}] Waiting for debaters to join...`);
  await new Promise(r => setTimeout(r, 5000));

  // --- Opening ---
  console.log(`\n[${DISPLAY_NAME}] ═══ Opening the Debate ═══\n`);

  await speak(
    `Open the debate. The topic is: "${debate.opening.topic}" ` +
    `The participants are: ${debate.participants.join(", ")}. ` +
    `Frame the tension, make it feel like something is at stake. ` +
    `Then address ${debate.opening.addressed_to} to give the first statement. ` +
    `2-3 sentences max.`
  );

  // Publish the opening topic as a transcript for context
  await publishTranscript(`[Topic] ${debate.opening.topic.trim()}`);

  // Set floor to moderated, opening speaker goes first
  await publishFloorState({
    holder: debate.opening.addressed_to,
    queue: debate.participants.filter(p => p !== debate.opening.addressed_to),
    mode: "moderated",
  });

  // Wait for the opening speaker
  const openingDeadline = Date.now() + MODERATED_TURN_MS;
  while (Date.now() < openingDeadline) {
    await new Promise(r => setTimeout(r, 1000));
    if (utteranceCount > 0) {
      await new Promise(r => setTimeout(r, 3000));
      break;
    }
  }

  // --- Run each phase ---
  for (let i = 0; i < debate.phases.length; i++) {
    currentPhaseIndex = i;
    const phase = debate.phases[i];

    // Announce the transition (skip if it's the first phase and we just opened)
    if (i > 0 || utteranceCount > 1) {
      await speak(
        `Transition to the next phase: "${phase.name}". ${phase.description ?? ""} ` +
        `Give a brief, energising transition line. 1-2 sentences.`
      );
    }

    await runPhase(phase);
  }

  // --- Closing ---
  console.log(`\n[${DISPLAY_NAME}] ═══ Closing the Debate ═══\n`);

  await speak(
    `The debate is ending. Reflect briefly on what happened — what shifted, ` +
    `what held firm, what surprised you. Don't resolve it too neatly. ` +
    `The mess is the point. 2-3 sentences.`
  );

  console.log(`\n[${DISPLAY_NAME}] Debate complete.\n`);
}

// ---------------------------------------------------------------------------
// Avatar state loop
// ---------------------------------------------------------------------------

const avatarLoop = setInterval(() => publishAvatarState(), 67);

// ---------------------------------------------------------------------------
// Run the debate
// ---------------------------------------------------------------------------

runDebate().catch((err) => {
  console.error(`[${DISPLAY_NAME}] Fatal error:`, err);
  process.exit(1);
});

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

process.on("SIGINT", () => {
  console.log(`\n[${DISPLAY_NAME}] Shutting down...`);
  clearInterval(avatarLoop);
  room.disconnect();
  process.exit(0);
});

process.on("SIGTERM", () => {
  clearInterval(avatarLoop);
  room.disconnect();
  process.exit(0);
});

// Keep alive
await new Promise<void>(resolve => {
  room.on(RoomEvent.Disconnected, () => resolve());
});
