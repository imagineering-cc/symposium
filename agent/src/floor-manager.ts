/**
 * Floor manager — controls turn-taking in the debate.
 *
 * Listens to `debate-control` data channel messages from the orchestrator
 * and decides when this agent may speak. For MVP, implements simple
 * alternating turns with jitter-based collision avoidance.
 */

import { EventEmitter } from "node:events";

export interface FloorState {
  /** Who currently holds the floor (null = nobody). */
  holder: string | null;
  /** Queue of figures waiting to speak. */
  queue: string[];
  /** Floor mode: open (anyone), addressed (specific figure), moderated (assigned). */
  mode: "open" | "addressed" | "moderated";
  /** For addressed mode: who is being addressed. */
  addressedTo?: string;
}

interface FloorManagerEvents {
  /** Emitted when this agent is granted the floor. */
  granted: [];
  /** Emitted when this agent should yield. */
  yield: [];
  /** Emitted when floor state changes. */
  "state-changed": [state: FloorState];
}

export class FloorManager extends EventEmitter {
  private characterId: string;
  private state: FloorState = {
    holder: null,
    queue: [],
    mode: "open",
  };
  private speaking = false;
  private lastSpeechEnd = 0;
  private jitterMs: number;

  constructor(characterId: string) {
    super();
    this.characterId = characterId;
    // Random jitter between 500ms-2000ms to prevent simultaneous starts
    this.jitterMs = 500 + Math.random() * 1500;
  }

  /** Update floor state from orchestrator's data channel message. */
  updateState(state: FloorState): void {
    this.state = state;
    this.emit("state-changed", state);

    // Check if we've been granted the floor
    if (state.holder === this.characterId) {
      this.emit("granted");
    } else if (this.speaking && state.holder !== this.characterId) {
      this.emit("yield");
    }
  }

  /**
   * Check whether this agent may speak right now.
   * Used in open mode with jitter-based collision avoidance.
   */
  maySpeak(): boolean {
    if (this.state.mode === "moderated") {
      return this.state.holder === this.characterId;
    }

    if (this.state.mode === "addressed") {
      return this.state.addressedTo === this.characterId;
    }

    // Open mode: nobody holds the floor, and enough time has passed
    if (this.state.holder !== null) return false;

    const elapsed = Date.now() - this.lastSpeechEnd;
    return elapsed >= this.jitterMs;
  }

  /** Mark this agent as currently speaking. */
  startSpeaking(): void {
    this.speaking = true;
    this.state.holder = this.characterId;
  }

  /** Mark this agent as done speaking. */
  stopSpeaking(): void {
    this.speaking = false;
    this.lastSpeechEnd = Date.now();
    // Randomize jitter for next turn
    this.jitterMs = 500 + Math.random() * 1500;
    if (this.state.holder === this.characterId) {
      this.state.holder = null;
    }
  }

  /** Whether this agent is currently speaking. */
  get isSpeaking(): boolean {
    return this.speaking;
  }

  /** Current floor state. */
  get currentState(): FloorState {
    return { ...this.state };
  }
}
