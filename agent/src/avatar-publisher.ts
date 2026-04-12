/**
 * Publishes avatar state (visemes, mood, energy) to the LiveKit data channel
 * so the viewer can drive TalkingHead instances.
 *
 * For MVP, we publish a simplified state: mood + speaking flag + energy level.
 * Full viseme weights will come when we add HeadAudio ML to the agent side.
 */

import type { LocalParticipant } from "@livekit/rtc-node";

export interface AvatarState {
  /** Character identifier. */
  id: string;
  /** Timestamp. */
  ts: number;
  /** Current mood tag. */
  mood: "neutral" | "thinking" | "excited" | "happy";
  /** Whether the agent is currently speaking. */
  speaking: boolean;
  /** Audio energy level (0-1). */
  energy: number;
}

export class AvatarPublisher {
  private characterId: string;
  private localParticipant: LocalParticipant | null = null;
  private encoder = new TextEncoder();
  private currentMood: AvatarState["mood"] = "neutral";
  private currentEnergy = 0;
  private speaking = false;

  constructor(characterId: string) {
    this.characterId = characterId;
  }

  /** Set the local participant for publishing. */
  setParticipant(participant: LocalParticipant): void {
    this.localParticipant = participant;
  }

  /** Update the current mood. */
  setMood(mood: AvatarState["mood"]): void {
    this.currentMood = mood;
  }

  /** Update speaking state and energy. */
  setSpeaking(speaking: boolean, energy = 0.5): void {
    this.speaking = speaking;
    this.currentEnergy = energy;
  }

  /** Publish current avatar state to the data channel. */
  async publish(): Promise<void> {
    if (!this.localParticipant) return;

    const state: AvatarState = {
      id: this.characterId,
      ts: Date.now(),
      mood: this.currentMood,
      speaking: this.speaking,
      energy: this.currentEnergy,
    };

    const data = this.encoder.encode(JSON.stringify(state));
    await this.localParticipant.publishData(data, {
      topic: "avatar-state",
      reliable: false,
    });
  }

  /**
   * Parse a mood tag from transcript text.
   * Returns the mood and the clean text without the tag.
   */
  static parseMoodTag(text: string): { mood: AvatarState["mood"] | null; cleanText: string } {
    const match = text.match(/^\[mood:(\w+)\]\s*/);
    if (match) {
      const mood = match[1] as AvatarState["mood"];
      if (["neutral", "thinking", "excited", "happy"].includes(mood)) {
        return { mood, cleanText: text.slice(match[0].length) };
      }
    }
    return { mood: null, cleanText: text };
  }
}
