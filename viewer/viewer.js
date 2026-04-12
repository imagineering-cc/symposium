/**
 * Symposium Viewer — browser app that renders debate avatars with TTS.
 *
 * Joins a LiveKit room as an observer, receives transcript messages,
 * speaks them aloud using the Web Speech API (browser-native TTS),
 * and renders avatar slots with speaking indicators.
 *
 * Each character gets a distinct voice via pitch/rate/voice selection.
 */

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

// ---------------------------------------------------------------------------
// Start screen
// ---------------------------------------------------------------------------

document.getElementById("start-btn").addEventListener("click", async () => {
  document.getElementById("start-screen").style.display = "none";
  document.getElementById("amphitheater").style.display = "block";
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

  // Highlight avatar while speaking
  const slot = document.getElementById(`avatar-${charId}`);
  if (slot) slot.classList.add("speaking");

  utterance.onend = () => {
    if (slot) slot.classList.remove("speaking");
    isSpeaking = false;
    processQueue();
  };

  utterance.onerror = () => {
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
      addAvatarSlot(charId);
      layoutAvatars();
    }
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    const charId = extractCharacterId(participant.identity);
    if (charId) {
      const slot = document.getElementById(`avatar-${charId}`);
      if (slot) slot.remove();
      agents.delete(charId);
      layoutAvatars();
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
      addAvatarSlot(charId);
    }
  }
  layoutAvatars();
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
      addAvatarSlot(data.speaker);
      layoutAvatars();
    }

    speakText(data.speaker, data.text);

    // Update status
    const meta = CHARACTER_META[data.speaker];
    if (meta) {
      document.getElementById("status").textContent = `${meta.name} is speaking...`;
    }
  }
}

// ---------------------------------------------------------------------------
// Avatar rendering
// ---------------------------------------------------------------------------

function addAvatarSlot(charId) {
  if (agents.has(charId)) return;
  agents.set(charId, { speaking: false, mood: "neutral" });

  const meta = CHARACTER_META[charId];
  const slot = document.createElement("div");
  slot.id = `avatar-${charId}`;
  slot.className = "avatar-slot";
  slot.innerHTML = `
    <div class="avatar-container" style="
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, ${meta.color}22, ${meta.color}11);
    ">
      <div style="
        width: 100px; height: 100px;
        border-radius: 50%;
        background: ${meta.color}33;
        border: 3px solid ${meta.color}66;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2.5rem;
        color: ${meta.color};
        font-family: Georgia, serif;
        transition: all 0.3s ease;
      ">${meta.name.split(" ").map(n => n[0]).join("")}</div>
    </div>
    <div class="avatar-name">${meta.name}</div>
    <div class="avatar-provider">${meta.provider}</div>
  `;

  document.getElementById("amphitheater").appendChild(slot);
}

function layoutAvatars() {
  const ids = Array.from(agents.keys());
  const n = ids.length;
  if (n === 0) return;

  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.42;
  const radiusX = Math.min(window.innerWidth * 0.4, 500);
  const radiusY = Math.min(window.innerHeight * 0.28, 220);

  ids.forEach((id, i) => {
    const angle = Math.PI - (i / Math.max(n - 1, 1)) * Math.PI;
    const x = cx + radiusX * Math.cos(angle) - 100;
    const y = cy - radiusY * Math.sin(angle) - 140;

    const slot = document.getElementById(`avatar-${id}`);
    if (slot) {
      slot.style.left = `${x}px`;
      slot.style.top = `${y}px`;
    }
  });
}

function updateAvatarState(state) {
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
  if (room) layoutAvatars();
});
