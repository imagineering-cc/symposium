/**
 * OpenAI Realtime voice pipeline — premium quality with full audio.
 *
 * Wraps OpenAIRealtimeSession + SymposiumAudioPipeline behind the
 * VoicePipeline interface for pluggable voice modes.
 */

import type { LocalParticipant, RemoteAudioTrack } from "@livekit/rtc-node";
import type { VoicePipeline, VoiceMode } from "./types.js";
import { OpenAIRealtimeSession } from "./openai-realtime.js";
import { SymposiumAudioPipeline } from "./audio-pipeline.js";

export interface RealtimePipelineOptions {
  apiKey: string;
  voice: string;
  characterDisplayName: string;
}

export class RealtimePipeline implements VoicePipeline {
  readonly mode: VoiceMode = "openai-realtime";

  private session: OpenAIRealtimeSession;
  private audio: SymposiumAudioPipeline;
  private connected = false;

  constructor(options: RealtimePipelineOptions) {
    this.session = new OpenAIRealtimeSession({
      apiKey: options.apiKey,
      voice: options.voice,
      systemPrompt: `You are the voice of ${options.characterDisplayName} in a live debate.
Your job is to speak whatever text is sent to you, naturally and in character.
Preserve any [mood:X] tags at the start of the text — they control avatar expression.
Keep the same voice register and tone throughout.
When you hear other participants speaking, transcribe what they say.`,
      silenceDurationMs: 1500,
    });

    this.audio = new SymposiumAudioPipeline(this.session);
  }

  async publishTrack(localParticipant: LocalParticipant, trackName: string): Promise<void> {
    if (!this.connected) {
      await this.session.connect();
      this.connected = true;
    }
    await this.audio.publishTrack(localParticipant, trackName);
  }

  async startInputLoop(): Promise<void> {
    await this.audio.startInputLoop();
  }

  addParticipant(identity: string, track: RemoteAudioTrack): void {
    this.audio.addParticipant(identity, track);
  }

  removeParticipant(identity: string): void {
    this.audio.removeParticipant(identity);
  }

  speak(text: string): void {
    this.session.sendText(text);
  }

  onTranscript(handler: (text: string) => void): void {
    this.session.on("input_transcript", handler);
  }

  onOwnTranscript(handler: (text: string, mood: string | null) => void): void {
    this.session.on("transcript", handler);
  }

  onDone(handler: () => void): void {
    this.session.on("done", handler);
  }

  async close(): Promise<void> {
    this.session.close();
    await this.audio.close();
  }
}
