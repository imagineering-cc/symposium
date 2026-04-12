/**
 * Avatar Renderer — manages multiple TalkingHead instances in an amphitheater.
 *
 * Each debater gets their own TalkingHead instance. Lip sync is driven by
 * TalkingHead's built-in speakText() which handles viseme animation natively.
 */

import { TalkingHead } from 'talkinghead';

const FALLBACK_AVATAR_URL = './avatars/dreamfinder.glb';

/** Per-character avatar URL. Falls back to shared model if not found. */
function avatarUrl(charId) {
  return `./avatars/${charId}.glb`;
}

export class AvatarRenderer {
  /** @type {HTMLElement} */
  container;

  /** @type {Map<string, { head: TalkingHead|null, el: HTMLElement, meta: object, speaking: boolean }>} */
  characters = new Map();

  /** Character IDs in insertion order */
  order = [];

  constructor(container) {
    this.container = container;
  }

  /**
   * Add a character to the amphitheater.
   */
  async addCharacter(charId, meta) {
    if (this.characters.has(charId)) return;

    const slot = document.createElement('div');
    slot.id = `avatar-3d-${charId}`;
    slot.className = 'avatar-3d-slot';

    // Initials for the badge overlay
    const initials = meta.name.split(' ').map(n => n[0]).join('');

    slot.innerHTML = `
      <div class="avatar-3d-canvas" id="avatar-canvas-${charId}"
           style="position: relative;">
        <div class="avatar-badge" style="
          position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
          background: ${meta.color}cc; color: #fff; padding: 2px 10px;
          border-radius: 12px; font-size: 0.65rem; font-family: Georgia, serif;
          letter-spacing: 0.05em; z-index: 2; pointer-events: none;
          white-space: nowrap;
        ">${meta.name}</div>
      </div>
    `;
    this.container.appendChild(slot);

    const canvasEl = slot.querySelector('.avatar-3d-canvas');

    let head = null;
    try {
      head = new TalkingHead(canvasEl, {
        ttsEndpoint: null,
        cameraView: 'upper',
      });

      // Try per-character model, fall back to shared Dreamfinder
      let modelUrl = avatarUrl(charId);
      try {
        const check = await fetch(modelUrl, { method: 'HEAD' });
        if (!check.ok) modelUrl = FALLBACK_AVATAR_URL;
      } catch { modelUrl = FALLBACK_AVATAR_URL; }

      await head.showAvatar({
        url: modelUrl,
        avatarMood: 'neutral',
        lipsyncLang: 'en',
      });

      console.log(`[AvatarRenderer] ${meta.name} using ${modelUrl}`);

      // Warm resting face
      head.setMood('neutral');

      console.log(`[AvatarRenderer] ${meta.name} loaded`);
    } catch (err) {
      console.error(`[AvatarRenderer] Failed to load ${meta.name}:`, err);
      // Fallback: styled initials
      canvasEl.style.display = 'flex';
      canvasEl.style.alignItems = 'center';
      canvasEl.style.justifyContent = 'center';
      canvasEl.style.background = `linear-gradient(135deg, ${meta.color}33, ${meta.color}11)`;
      canvasEl.innerHTML = `
        <div style="
          width: 80px; height: 80px; border-radius: 50%;
          background: ${meta.color}44; border: 3px solid ${meta.color}88;
          display: flex; align-items: center; justify-content: center;
          font-size: 2rem; color: ${meta.color}; font-family: Georgia, serif;
        ">${initials}</div>
        <div class="avatar-badge" style="
          position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
          background: ${meta.color}cc; color: #fff; padding: 2px 10px;
          border-radius: 12px; font-size: 0.65rem; white-space: nowrap;
        ">${meta.name}</div>
      `;
      head = null;
    }

    this.characters.set(charId, { head, el: slot, meta, speaking: false });
    this.order.push(charId);
    this.layoutAll();
  }

  removeCharacter(charId) {
    const entry = this.characters.get(charId);
    if (!entry) return;
    entry.el.remove();
    this.characters.delete(charId);
    this.order = this.order.filter(id => id !== charId);
    this.layoutAll();
  }

  /**
   * Make the avatar speak text — uses TalkingHead's native lip sync.
   * This drives proper viseme animation, not just jaw bobbing.
   */
  async triggerSpeech(charId, text) {
    const entry = this.characters.get(charId);
    if (!entry) return;

    entry.speaking = true;
    entry.el.classList.add('speaking');

    if (entry.head) {
      try {
        // TalkingHead's speakText drives viseme-based lip animation
        // from the text content — no audio needed
        await entry.head.speakText(text, {
          lipsync: true,
          tts: null, // We handle TTS via browser Speech API separately
        });
      } catch (err) {
        // speakText might not work without TTS — fall back to emoji speak
        try {
          await entry.head.speakEmoji('😊');
        } catch (_) {}
      }
    }

    entry.speaking = false;
    entry.el.classList.remove('speaking');
  }

  /**
   * Set speaking state (visual indicator only — use triggerSpeech for lip sync).
   */
  setSpeaking(charId, speaking) {
    const entry = this.characters.get(charId);
    if (!entry) return;
    entry.speaking = speaking;
    if (speaking) {
      entry.el.classList.add('speaking');
    } else {
      entry.el.classList.remove('speaking');
    }
  }

  setMood(charId, mood) {
    const entry = this.characters.get(charId);
    if (!entry?.head) return;
    try { entry.head.setMood(mood); } catch (_) {}
  }

  handleAvatarState(state) {
    if (!state?.id) return;
    this.setSpeaking(state.id, !!state.speaking);
    if (state.mood) this.setMood(state.id, state.mood);
  }

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------

  layoutAll() {
    const n = this.order.length;
    if (n === 0) return;

    const W = this.container.clientWidth || window.innerWidth;
    const H = this.container.clientHeight || window.innerHeight;

    const slotW = Math.min(220, W / (n + 1));
    const slotH = slotW * 1.3;

    const cx = W / 2;
    const cy = H * 0.42;
    const radiusX = Math.min(W * 0.42, 550);
    const radiusY = Math.min(H * 0.28, 250);

    this.order.forEach((id, i) => {
      const entry = this.characters.get(id);
      if (!entry) return;

      const angle = Math.PI - (i / Math.max(n - 1, 1)) * Math.PI;
      const x = cx + radiusX * Math.cos(angle) - slotW / 2;
      const y = cy - radiusY * Math.sin(angle) - slotH / 2;

      entry.el.style.left = `${x}px`;
      entry.el.style.top = `${y}px`;
      entry.el.style.width = `${slotW}px`;
      entry.el.style.height = `${slotH + 30}px`;

      const canvas = entry.el.querySelector('.avatar-3d-canvas');
      if (canvas) {
        canvas.style.width = `${slotW}px`;
        canvas.style.height = `${slotH}px`;
      }
    });
  }
}
