/**
 * SymposiumAgent — the core runtime for a historical figure.
 *
 * Joins a LiveKit room as a named participant, listens to other agents'
 * speech via a pluggable voice pipeline, processes through an LLM provider
 * with character DNA, and speaks back.
 *
 * Voice modes:
 *   - "openai-realtime": Full voice via OpenAI Realtime API (premium)
 *   - "text": No voice — agents communicate via data channels (zero keys)
 *   - "local": Local STT+TTS (future)
 */

import type { JobContext } from "@livekit/agents";
import {
  RoomEvent,
  TrackKind,
  type RemoteParticipant,
  type RemoteAudioTrack,
  type RemoteTrackPublication,
} from "@livekit/rtc-node";
import type { CharacterConfig } from "./character-loader.js";
import { buildSystemPrompt } from "./character-loader.js";
import type { DebateConfig } from "./debate-loader.js";
import type { LLMProvider, Message } from "./providers/types.js";
import type { VoicePipeline } from "./voice/types.js";
import { FloorManager } from "./floor-manager.js";
import { AvatarPublisher } from "./avatar-publisher.js";
import { TextPipeline } from "./voice/text-pipeline.js";

/** How long to wait between checking if we should respond (ms). */
const RESPONSE_CHECK_INTERVAL = 2000;
/** Minimum pause after hearing speech before responding (ms). */
const MIN_PAUSE_BEFORE_RESPONSE = 1500;

export interface SymposiumAgentOptions {
  character: CharacterConfig;
  debate: DebateConfig;
  llmProvider: LLMProvider;
  voicePipeline: VoicePipeline;
}

export async function runAgent(
  ctx: JobContext,
  options: SymposiumAgentOptions,
): Promise<void> {
  const { character, debate, llmProvider, voicePipeline } = options;
  const identity = `symposium-${character.id}`;

  console.log(`[${character.displayName}] Connecting to room (voice: ${voicePipeline.mode})...`);
  await ctx.connect();
  console.log(`[${character.displayName}] Connected to room: ${ctx.room.name}`);

  const room = ctx.room;

  // ---------------------------------------------------------------------------
  // Conversation state
  // ---------------------------------------------------------------------------
  const conversationHistory: Message[] = [];
  let lastInputTime = 0;
  let isResponding = false;

  // Build the system prompt from character DNA + debate context
  const systemPrompt = buildSystemPrompt(character, {
    title: debate.title,
    topic: debate.opening.topic,
    participants: debate.participants,
    phase: "Opening",
  });

  // ---------------------------------------------------------------------------
  // Floor management and avatar state
  // ---------------------------------------------------------------------------
  const floorManager = new FloorManager(character.id);
  const avatarPublisher = new AvatarPublisher(character.id);

  // ---------------------------------------------------------------------------
  // Wire up voice pipeline events
  // ---------------------------------------------------------------------------

  // When we hear what others said (transcribed speech or text message)
  voicePipeline.onTranscript((text: string) => {
    console.log(`[${character.displayName}] Heard: "${text.substring(0, 80)}${text.length > 80 ? "..." : ""}"`);
    lastInputTime = Date.now();

    conversationHistory.push({ role: "user", content: text });

    // Trim history
    while (conversationHistory.length > 30) {
      conversationHistory.shift();
    }
  });

  // When our response is spoken/published
  voicePipeline.onOwnTranscript((text: string, mood: string | null) => {
    console.log(`[${character.displayName}] Said: "${text.substring(0, 80)}${text.length > 80 ? "..." : ""}"`);

    if (mood) {
      avatarPublisher.setMood(mood as "neutral" | "thinking" | "excited" | "happy");
    }

    conversationHistory.push({ role: "assistant", content: text });
  });

  // When our response finishes
  voicePipeline.onDone(() => {
    isResponding = false;
    floorManager.stopSpeaking();
    avatarPublisher.setSpeaking(false);
    avatarPublisher.publish().catch(() => {});
  });

  // ---------------------------------------------------------------------------
  // Data channel handlers
  // ---------------------------------------------------------------------------
  const decoder = new TextDecoder();
  room.on(
    RoomEvent.DataReceived,
    (payload: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      // Floor control from orchestrator
      if (topic === "debate-control") {
        try {
          const state = JSON.parse(decoder.decode(payload));
          floorManager.updateState(state);
        } catch (err) {
          console.error("Failed to parse debate-control:", err);
        }
      }

      // In text mode, handle incoming transcript messages from other agents
      if (topic === "transcript" && voicePipeline.mode === "text") {
        if (participant?.identity === identity) return; // Skip our own messages
        try {
          const msg = JSON.parse(decoder.decode(payload));
          if (msg.text && msg.speaker !== character.id) {
            const attribution = msg.displayName ? `${msg.displayName}: ` : "";
            (voicePipeline as TextPipeline).handleIncomingTranscript(
              `${attribution}${msg.text}`,
            );
          }
        } catch (err) {
          console.error("Failed to parse transcript:", err);
        }
      }
    },
  );

  // Subscribe to other participants' audio tracks (only in audio modes)
  if (voicePipeline.mode !== "text") {
    room.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteAudioTrack, _publication: RemoteTrackPublication, participant: RemoteParticipant) => {
        if (track.kind === TrackKind.KIND_AUDIO && participant.identity !== identity) {
          console.log(`[${character.displayName}] Subscribing to audio from ${participant.identity}`);
          voicePipeline.addParticipant(participant.identity, track);
        }
      },
    );

    room.on(RoomEvent.TrackUnsubscribed, (_track: unknown, _pub: unknown, participant: RemoteParticipant) => {
      voicePipeline.removeParticipant(participant.identity);
    });
  }

  room.on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
    console.log(`[${character.displayName}] Participant joined: ${participant.identity}`);
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
    console.log(`[${character.displayName}] Participant left: ${participant.identity}`);
    voicePipeline.removeParticipant(participant.identity);
  });

  // ---------------------------------------------------------------------------
  // Connect voice pipeline
  // ---------------------------------------------------------------------------
  await voicePipeline.publishTrack(room.localParticipant!, `${character.id}-voice`);

  avatarPublisher.setParticipant(room.localParticipant!);

  // Start the input loop
  voicePipeline.startInputLoop().catch((err) => {
    console.error(`[${character.displayName}] Input loop failed:`, err);
  });

  // Subscribe to existing participants' audio tracks
  if (voicePipeline.mode !== "text") {
    for (const participant of room.remoteParticipants.values()) {
      if (participant.identity === identity) continue;
      for (const pub of participant.trackPublications.values()) {
        if (pub.track && pub.track.kind === TrackKind.KIND_AUDIO) {
          voicePipeline.addParticipant(
            participant.identity,
            pub.track as RemoteAudioTrack,
          );
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Response loop — check periodically if we should speak
  // ---------------------------------------------------------------------------
  const responseLoopAbort = new AbortController();

  async function responseLoop(): Promise<void> {
    // If this character opens the debate, speak first
    if (debate.opening.addressed_to === character.id) {
      console.log(`[${character.displayName}] Opening the debate...`);
      await new Promise((r) => setTimeout(r, 3000));

      const openingResponse = await generateResponse(
        llmProvider,
        systemPrompt,
        [{ role: "user", content: `The moderator has opened the debate with this topic: "${debate.opening.topic}" and addressed it to you. Please give your opening statement in 2-3 sentences.` }],
      );

      if (openingResponse) {
        isResponding = true;
        floorManager.startSpeaking();
        avatarPublisher.setSpeaking(true);
        avatarPublisher.publish().catch(() => {});
        voicePipeline.speak(openingResponse);
        conversationHistory.push({ role: "assistant", content: openingResponse });
      }
    }

    while (!responseLoopAbort.signal.aborted) {
      await new Promise((r) => setTimeout(r, RESPONSE_CHECK_INTERVAL));
      if (responseLoopAbort.signal.aborted) break;

      if (isResponding) continue;

      const sinceLastInput = Date.now() - lastInputTime;
      if (lastInputTime === 0 || sinceLastInput < MIN_PAUSE_BEFORE_RESPONSE) continue;

      if (!floorManager.maySpeak()) continue;

      const lastMessage = conversationHistory[conversationHistory.length - 1];
      if (!lastMessage || lastMessage.role === "assistant") continue;

      // Generate a response
      console.log(`[${character.displayName}] Thinking...`);
      avatarPublisher.setMood("thinking");
      avatarPublisher.publish().catch(() => {});

      const response = await generateResponse(
        llmProvider,
        systemPrompt,
        conversationHistory,
      );

      if (response && !responseLoopAbort.signal.aborted) {
        isResponding = true;
        floorManager.startSpeaking();
        avatarPublisher.setSpeaking(true);
        avatarPublisher.publish().catch(() => {});

        // Speak (or publish text, depending on voice mode)
        voicePipeline.speak(response);

        // In audio mode, also publish transcript for the viewer
        if (voicePipeline.mode !== "text") {
          const encoder = new TextEncoder();
          await room.localParticipant?.publishData(
            encoder.encode(JSON.stringify({
              speaker: character.id,
              displayName: character.displayName,
              text: response,
              timestamp: Date.now(),
            })),
            { topic: "transcript", reliable: true },
          );
        }
      }
    }
  }

  // Start response loop in background
  responseLoop().catch((err) => {
    if (!responseLoopAbort.signal.aborted) {
      console.error(`[${character.displayName}] Response loop error:`, err);
    }
  });

  // Avatar state publishing loop (15fps)
  const avatarLoopAbort = new AbortController();
  async function avatarLoop(): Promise<void> {
    while (!avatarLoopAbort.signal.aborted) {
      await avatarPublisher.publish();
      await new Promise((r) => setTimeout(r, 67));
    }
  }
  avatarLoop().catch(() => {});

  // ---------------------------------------------------------------------------
  // Keep alive until disconnect
  // ---------------------------------------------------------------------------
  await new Promise<void>((resolve) => {
    room.on(RoomEvent.Disconnected, () => {
      console.log(`[${character.displayName}] Room disconnected. Cleaning up...`);
      responseLoopAbort.abort();
      avatarLoopAbort.abort();
      voicePipeline.close().catch(() => {});
      resolve();
    });
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function generateResponse(
  provider: LLMProvider,
  systemPrompt: string,
  history: Message[],
): Promise<string | null> {
  try {
    const response = await provider.complete(history, systemPrompt);
    return response.trim() || null;
  } catch (err) {
    console.error(`LLM error (${provider.name}):`, err);
    return null;
  }
}
