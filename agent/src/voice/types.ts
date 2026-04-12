/**
 * Voice pipeline abstraction — pluggable STT + TTS.
 *
 * Three modes:
 *   - "openai-realtime": Full voice via OpenAI Realtime API (premium, best quality)
 *   - "local": Whisper.cpp (STT) + Piper (TTS) — free, runs locally
 *   - "text": No voice at all — agents communicate via data channels (zero keys)
 */

import type { LocalParticipant, RemoteAudioTrack } from "@livekit/rtc-node";

export type VoiceMode = "openai-realtime" | "local" | "text";

/**
 * Abstract voice pipeline that connects an agent to the LiveKit room
 * for audio input/output, or operates in text-only mode.
 */
export interface VoicePipeline {
  /** The voice mode this pipeline uses. */
  readonly mode: VoiceMode;

  /** Publish the agent's audio track (no-op in text mode). */
  publishTrack(localParticipant: LocalParticipant, trackName: string): Promise<void>;

  /** Start listening to room audio (no-op in text mode). */
  startInputLoop(): Promise<void>;

  /** Add a remote participant's audio to the input mix. */
  addParticipant(identity: string, track: RemoteAudioTrack): void;

  /** Remove a participant from the input mix. */
  removeParticipant(identity: string): void;

  /** Speak text aloud (or publish as text message in text mode). */
  speak(text: string): void;

  /** Register a handler for when speech from others is transcribed. */
  onTranscript(handler: (text: string) => void): void;

  /** Register a handler for when our own speech transcript is available. */
  onOwnTranscript(handler: (text: string, mood: string | null) => void): void;

  /** Register a handler for when speech output finishes. */
  onDone(handler: () => void): void;

  /** Clean up resources. */
  close(): Promise<void>;
}
