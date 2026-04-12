/**
 * Symposium Viewer — browser app that renders debate avatars with TTS.
 *
 * Joins a LiveKit room as an observer, receives transcript messages,
 * speaks them aloud using the Web Speech API (browser-native TTS),
 * and renders 3D TalkingHead avatars in an amphitheater layout.
 *
 * Each character gets a distinct voice via pitch/rate/voice selection,
 * and a 3D avatar (shared GLB model with per-character color tint).
 */

import { AvatarRenderer } from './avatar-renderer.js';

// LiveKit JS SDK from CDN
const LIVEKIT_SDK_URL = "https://cdn.jsdelivr.net/npm/livekit-client@2/dist/livekit-client.umd.js";

/** Character metadata for display and TTS voice. */
const CHARACTER_META = {
  turing:        { name: "Alan Turing",       provider: "Claude",  color: "#7b68ee", pitch: 1.0,  rate: 0.95 },
  godel:         { name: "Kurt Godel",        provider: "Claude",  color: "#9370db", pitch: 0.85, rate: 0.85 },
  shannon:       { name: "Claude Shannon",    provider: "GPT-4o",  color: "#3cb371", pitch: 1.1,  rate: 1.05 },
  nash:          { name: "John Nash",         provider: "Gemini",  color: "#4682b4", pitch: 0.9,  rate: 0.9  },
  lovelace:      { name: "Ada Lovelace",      provider: "GPT-4o",  color: "#db7093", pitch: 1.3,  rate: 0.95 },
  "von-neumann": { name: "John von Neumann",  provider: "Gemini",  color: "#cd853f", pitch: 0.95, rate: 1.1  },
  wiener:        { name: "Norbert Wiener",    provider: "Claude",  color: "#8fbc8f", pitch: 0.8,  rate: 0.9  },
  dijkstra:      { name: "Edsger Dijkstra",   provider: "Ollama",  color: "#b0c4de", pitch: 1.05, rate: 0.85 },
};

let room = null;
const agents = new Map();
let speechQueue = [];
let isSpeaking = false;

/** @type {AvatarRenderer} */
let avatarRenderer = null;

// ---------------------------------------------------------------------------
// Start screen
// ---------------------------------------------------------------------------

document.getElementById("start-btn").addEventListener("click", async () => {
  document.getElementById("start-screen").style.display = "none";
  document.getElementById("amphitheater").style.display = "block";

  // Initialize the 3D avatar renderer
  avatarRenderer = new AvatarRenderer(document.getElementById("amphitheater"));

  await connectToRoom();
});

// ---------------------------------------------------------------------------
// Browser TTS
// ---------------------------------------------------------------------------

/** Available voices, populated on load. */
let voices = [];

function loadVoices() {
  voices = speechSynthesis.getVoices();
  console.log(`[TTS] ${voices.length} voices available`);
}

// Voices load async in some browsers
speechSynthesis.onvoiceschanged = loadVoices;
loadVoices();

/**
 * Speak text aloud using the Web Speech API.
 * Each character gets a distinct pitch and rate.
 * Queues utterances so characters don't talk over each other.
 */
function speakText(charId, text) {
  speechQueue.push({ charId, text });
  processQueue();
}

function processQueue() {
  if (isSpeaking || speechQueue.length === 0) return;
  isSpeaking = true;

  const { charId, text } = speechQueue.shift();
  const meta = CHARACTER_META[charId];
  if (!meta) { isSpeaking = false; processQueue(); return; }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.pitch = meta.pitch;
  utterance.rate = meta.rate;
  utterance.volume = 1.0;

  // Try to pick a distinct voice for each character
  if (voices.length > 0) {
    // Prefer English voices, spread across available options
    const englishVoices = voices.filter(v => v.lang.startsWith("en"));
    const pool = englishVoices.length > 0 ? englishVoices : voices;
    const charIndex = Object.keys(CHARACTER_META).indexOf(charId);
    utterance.voice = pool[charIndex % pool.length];
  }

  // Highlight avatar while speaking (via 3D renderer)
  if (avatarRenderer) {
    avatarRenderer.setSpeaking(charId, true);
  }

  // Also highlight legacy slot if present
  const slot = document.getElementById(`avatar-${charId}`);
  if (slot) slot.classList.add("speaking");

  utterance.onend = () => {
    if (avatarRenderer) avatarRenderer.setSpeaking(charId, false);
    if (slot) slot.classList.remove("speaking");
    isSpeaking = false;
    processQueue();
  };

  utterance.onerror = () => {
    if (avatarRenderer) avatarRenderer.setSpeaking(charId, false);
    if (slot) slot.classList.remove("speaking");
    isSpeaking = false;
    processQueue();
  };

  speechSynthesis.speak(utterance);
}

// ---------------------------------------------------------------------------
// LiveKit connection
// ---------------------------------------------------------------------------

async function connectToRoom() {
  const status = document.getElementById("status");
  status.textContent = "Loading LiveKit SDK...";

  await loadScript(LIVEKIT_SDK_URL);
  const { Room, RoomEvent, Track } = window.LivekitClient;

  status.textContent = "Requesting token...";
  const tokenData = await fetch("/api/token?room=symposium").then((r) => r.json());

  room = new Room();

  // --- Event handlers ---

  room.on(RoomEvent.ParticipantConnected, (participant) => {
    const charId = extractCharacterId(participant.identity);
    if (charId && CHARACTER_META[charId]) {
      console.log(`Agent joined: ${CHARACTER_META[charId].name}`);
      ensureAvatar(charId);
    }
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    const charId = extractCharacterId(participant.identity);
    if (charId) {
      // Remove from 3D renderer
      if (avatarRenderer) avatarRenderer.removeCharacter(charId);
      // Remove legacy slot
      const slot = document.getElementById(`avatar-${charId}`);
      if (slot) slot.remove();
      agents.delete(charId);
    }
  });

  // Audio: auto-attach (for future openai-realtime voice mode)
  room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
    if (track.kind === Track.Kind.Audio) {
      const el = track.attach();
      el.id = `audio-${participant.identity}`;
      document.body.appendChild(el);
    }
  });

  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    track.detach().forEach((el) => el.remove());
  });

  // Data channels
  room.on(RoomEvent.DataReceived, (payload, participant, kind, topic) => {
    const text = new TextDecoder().decode(payload);
    try {
      const data = JSON.parse(text);

      if (topic === "avatar-state") {
        updateAvatarState(data);
      } else if (topic === "transcript") {
        handleTranscript(data);
      } else if (topic === "debate-control") {
        updateDebateState(data);
      }
    } catch (err) {
      console.error("Failed to parse data channel message:", err);
    }
  });

  // --- Connect ---

  status.textContent = "Connecting to room...";
  await room.connect(tokenData.url, tokenData.token);
  status.textContent = "Connected — waiting for debaters...";

  // Add existing participants
  for (const participant of room.remoteParticipants.values()) {
    const charId = extractCharacterId(participant.identity);
    if (charId && CHARACTER_META[charId]) {
      ensureAvatar(charId);
    }
  }
}

// ---------------------------------------------------------------------------
// Transcript handling — display + TTS
// ---------------------------------------------------------------------------

function handleTranscript(data) {
  // Add to visual transcript
  addTranscriptEntry(data);

  // Speak aloud via browser TTS
  if (data.speaker && data.text) {
    // Also ensure avatar slot exists
    if (!agents.has(data.speaker) && CHARACTER_META[data.speaker]) {
      ensureAvatar(data.speaker);
    }

    speakText(data.speaker, data.text);

    // Trigger mouth animation on the 3D avatar (backup if avatar-state
    // messages aren't flowing — the TTS onend will stop it)
    if (avatarRenderer) {
      avatarRenderer.triggerSpeech(data.speaker, data.text);
    }

    // Update status
    const meta = CHARACTER_META[data.speaker];
    if (meta) {
      document.getElementById("status").textContent = `${meta.name} is speaking...`;
    }
  }
}

// ---------------------------------------------------------------------------
// Avatar management — 3D (primary) + legacy fallback
// ---------------------------------------------------------------------------

/**
 * Ensure a character has both a 3D avatar and is tracked in state.
 */
async function ensureAvatar(charId) {
  if (agents.has(charId)) return;
  agents.set(charId, { speaking: false, mood: "neutral" });

  const meta = CHARACTER_META[charId];
  if (!meta) return;

  const loadingEl = document.getElementById("avatar-loading");

  // Add to 3D renderer
  if (avatarRenderer) {
    if (loadingEl) {
      loadingEl.textContent = `Loading ${meta.name}...`;
      loadingEl.classList.remove("hidden");
    }

    await avatarRenderer.addCharacter(charId, meta);

    // Hide loading indicator once all current agents are loaded
    if (loadingEl) loadingEl.classList.add("hidden");
  }
}

function updateAvatarState(state) {
  // Forward to 3D renderer
  if (avatarRenderer) {
    avatarRenderer.handleAvatarState(state);
  }

  // Legacy DOM fallback
  const slot = document.getElementById(`avatar-${state.id}`);
  if (!slot) return;
  if (state.speaking) {
    slot.classList.add("speaking");
  } else {
    slot.classList.remove("speaking");
  }
}

// ---------------------------------------------------------------------------
// Transcript display
// ---------------------------------------------------------------------------

function addTranscriptEntry(data) {
  const container = document.getElementById("transcript");
  const meta = CHARACTER_META[data.speaker] ?? { name: data.displayName ?? "Unknown", color: "#888" };

  const entry = document.createElement("div");
  entry.className = "transcript-entry";
  entry.innerHTML = `
    <span class="transcript-speaker" style="color: ${meta.color}">${meta.name}:</span>
    <span class="transcript-text">${escapeHtml(data.text)}</span>
  `;

  container.appendChild(entry);
  container.scrollTop = container.scrollHeight;

  while (container.children.length > 50) {
    container.removeChild(container.firstChild);
  }
}

function updateDebateState(data) {
  const titleEl = document.getElementById("debate-title");
  if (data.topic) {
    titleEl.textContent = `"${data.topic}"`;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractCharacterId(identity) {
  const match = identity?.match(/^symposium-(.+)$/);
  return match?.[1] ?? null;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function loadScript(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

window.addEventListener("resize", () => {
  if (avatarRenderer) avatarRenderer.layoutAll();
});
