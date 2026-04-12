/**
 * Symposium Viewer — browser app that renders debate avatars.
 *
 * Joins a LiveKit room as an observer, receives audio from all agents,
 * and drives avatar state from data channel messages.
 *
 * For MVP: renders placeholder avatars (styled divs with names and
 * speaking indicators) instead of full TalkingHead 3D models.
 * TalkingHead integration comes in Phase 2.
 */

// LiveKit JS SDK from CDN
const LIVEKIT_SDK_URL = "https://cdn.jsdelivr.net/npm/livekit-client@2/dist/livekit-client.umd.js";

/** Character metadata for display. */
const CHARACTER_META = {
  turing:       { name: "Alan Turing",      provider: "Claude",  color: "#7b68ee" },
  godel:        { name: "Kurt Godel",       provider: "Claude",  color: "#9370db" },
  shannon:      { name: "Claude Shannon",   provider: "GPT-4o",  color: "#3cb371" },
  nash:         { name: "John Nash",        provider: "Gemini",  color: "#4682b4" },
  lovelace:     { name: "Ada Lovelace",     provider: "GPT-4o",  color: "#db7093" },
  "von-neumann": { name: "John von Neumann", provider: "Gemini", color: "#cd853f" },
  wiener:       { name: "Norbert Wiener",   provider: "Claude",  color: "#8fbc8f" },
  dijkstra:     { name: "Edsger Dijkstra",  provider: "Ollama",  color: "#b0c4de" },
};

let room = null;

// ---------------------------------------------------------------------------
// Start screen
// ---------------------------------------------------------------------------

document.getElementById("start-btn").addEventListener("click", async () => {
  document.getElementById("start-screen").style.display = "none";
  document.getElementById("amphitheater").style.display = "block";
  await connectToRoom();
});

// ---------------------------------------------------------------------------
// LiveKit connection
// ---------------------------------------------------------------------------

async function connectToRoom() {
  const status = document.getElementById("status");
  status.textContent = "Loading LiveKit SDK...";

  // Dynamically load LiveKit SDK
  await loadScript(LIVEKIT_SDK_URL);
  const { Room, RoomEvent, Track } = window.LivekitClient;

  status.textContent = "Requesting token...";
  const tokenData = await fetch("/api/token?room=symposium").then((r) => r.json());

  room = new Room();

  // Track which agents are in the room
  const agents = new Map();

  // --- Event handlers ---

  room.on(RoomEvent.ParticipantConnected, (participant) => {
    const charId = extractCharacterId(participant.identity);
    if (charId && CHARACTER_META[charId]) {
      console.log(`Agent joined: ${CHARACTER_META[charId].name}`);
      addAvatarSlot(charId, agents);
      layoutAvatars(agents);
    }
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    const charId = extractCharacterId(participant.identity);
    if (charId) {
      const slot = document.getElementById(`avatar-${charId}`);
      if (slot) slot.remove();
      agents.delete(charId);
      layoutAvatars(agents);
    }
  });

  // Audio: auto-attach to audio elements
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
        addTranscriptEntry(data);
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
  status.textContent = `Connected as observer`;

  // Add existing participants
  for (const participant of room.remoteParticipants.values()) {
    const charId = extractCharacterId(participant.identity);
    if (charId && CHARACTER_META[charId]) {
      addAvatarSlot(charId, agents);
    }
  }
  layoutAvatars(agents);
}

// ---------------------------------------------------------------------------
// Avatar rendering (MVP: styled divs, not 3D models)
// ---------------------------------------------------------------------------

function addAvatarSlot(charId, agents) {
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
      font-size: 4rem;
      background: linear-gradient(135deg, ${meta.color}22, ${meta.color}11);
    ">
      <div style="
        width: 80px; height: 80px;
        border-radius: 50%;
        background: ${meta.color}33;
        border: 2px solid ${meta.color}66;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2rem;
        color: ${meta.color};
      ">${meta.name[0]}</div>
    </div>
    <div class="avatar-name">${meta.name}</div>
    <div class="avatar-provider">${meta.provider}</div>
  `;

  document.getElementById("amphitheater").appendChild(slot);
}

function layoutAvatars(agents) {
  const ids = Array.from(agents.keys());
  const n = ids.length;
  if (n === 0) return;

  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.45;
  const radiusX = Math.min(window.innerWidth * 0.4, 500);
  const radiusY = Math.min(window.innerHeight * 0.3, 250);

  // Arrange in a semicircle (arc from π to 0, i.e., left to right)
  ids.forEach((id, i) => {
    const angle = Math.PI - (i / Math.max(n - 1, 1)) * Math.PI;
    const x = cx + radiusX * Math.cos(angle) - 100; // center the 200px slot
    const y = cy - radiusY * Math.sin(angle) - 140; // center the 280px slot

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
// Transcript
// ---------------------------------------------------------------------------

function addTranscriptEntry(data) {
  const container = document.getElementById("transcript");
  const meta = CHARACTER_META[data.speaker] ?? { name: data.displayName ?? "Unknown" };

  const entry = document.createElement("div");
  entry.className = "transcript-entry";
  entry.innerHTML = `
    <span class="transcript-speaker">${meta.name}:</span>
    <span class="transcript-text">${escapeHtml(data.text)}</span>
  `;

  container.appendChild(entry);
  container.scrollTop = container.scrollHeight;

  // Keep max 20 entries
  while (container.children.length > 20) {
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

// Handle window resize
window.addEventListener("resize", () => {
  if (room) {
    const agents = new Map();
    for (const p of room.remoteParticipants.values()) {
      const charId = extractCharacterId(p.identity);
      if (charId) agents.set(charId, {});
    }
    layoutAvatars(agents);
  }
});
