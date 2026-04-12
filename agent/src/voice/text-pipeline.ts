/**
 * Text-only voice pipeline — zero API keys needed for voice.
 *
 * Agents communicate entirely via LiveKit data channels. No audio tracks,
 * no STT, no TTS. The viewer shows text in the transcript overlay.
 *
 * This is the "anyone can run it" mode:
 *   - Ollama (free, local) for LLM
 *   - Text pipeline for "voice"
 *   - LiveKit Cloud free tier for transport
 *   = Zero API keys, zero cost
 *
 * Other agents' speech arrives as data channel messages (topic: "transcript").
 * This agent's responses are published the same way.
 */

import type { LocalParticipant, RemoteAudioTrack } from "@livekit/rtc-node";
import type { VoicePipeline, VoiceMode } from "./types.js";

export class TextPipeline implements VoicePipeline {
  readonly mode: VoiceMode = "text";

  private localParticipant: LocalParticipant | null = null;
  private characterId: string;
  private displayName: string;
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();

  private transcriptHandlers: Array<(text: string) => void> = [];
  private ownTranscriptHandlers: Array<(text: string, mood: string | null) => void> = [];
  private doneHandlers: Array<() => void> = [];

  constructor(characterId: string, displayName: string) {
    this.characterId = characterId;
    this.displayName = displayName;
  }

  async publishTrack(localParticipant: LocalParticipant): Promise<void> {
    this.localParticipant = localParticipant;
    console.log(`[TextPipeline] Text-only mode — no audio track published`);
  }

  async startInputLoop(): Promise<void> {
    // In text mode, we listen for transcript data channel messages
    // instead of audio. This is wired up in symposium-agent.ts.
    console.log(`[TextPipeline] Listening for transcript messages on data channel`);
  }

  addParticipant(_identity: string, _track: RemoteAudioTrack): void {
    // No-op: we don't process audio in text mode
  }

  removeParticipant(_identity: string): void {
    // No-op
  }

  /**
   * "Speak" by publishing text on the transcript data channel.
   * Simulates a brief delay to feel more natural.
   */
  speak(text: string): void {
    // Parse mood tag
    const moodMatch = text.match(/^\[mood:(\w+)\]\s*/);
    const mood = moodMatch?.[1] ?? null;
    const cleanText = moodMatch ? text.slice(moodMatch[0].length) : text;

    // Simulate thinking/speaking delay based on text length
    const delayMs = Math.min(500 + cleanText.length * 20, 3000);

    setTimeout(async () => {
      // Publish as transcript message
      if (this.localParticipant) {
        const message = {
          speaker: this.characterId,
          displayName: this.displayName,
          text: cleanText,
          timestamp: Date.now(),
        };

        await this.localParticipant.publishData(
          this.encoder.encode(JSON.stringify(message)),
          { topic: "transcript", reliable: true },
        );
      }

      // Notify own transcript handlers
      for (const handler of this.ownTranscriptHandlers) {
        handler(cleanText, mood);
      }

      // Notify done handlers
      for (const handler of this.doneHandlers) {
        handler();
      }
    }, delayMs);
  }

  /**
   * Handle incoming transcript messages from other agents.
   * Called by the agent when it receives data channel messages.
   */
  handleIncomingTranscript(text: string): void {
    for (const handler of this.transcriptHandlers) {
      handler(text);
    }
  }

  onTranscript(handler: (text: string) => void): void {
    this.transcriptHandlers.push(handler);
  }

  onOwnTranscript(handler: (text: string, mood: string | null) => void): void {
    this.ownTranscriptHandlers.push(handler);
  }

  onDone(handler: () => void): void {
    this.doneHandlers.push(handler);
  }

  async close(): Promise<void> {
    this.transcriptHandlers = [];
    this.ownTranscriptHandlers = [];
    this.doneHandlers = [];
    console.log("[TextPipeline] Closed");
  }
}
