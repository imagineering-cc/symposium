/**
 * Avatar Renderer — manages multiple TalkingHead instances arranged in a
 * semicircular amphitheater layout.
 *
 * Each debater gets their own TalkingHead, all using the same Dreamfinder
 * GLB model for now (differentiated by color tint). Lip sync is driven
 * by the speaking state from avatar-state data channel messages — no local
 * audio analysis needed for MVP.
 *
 * Usage:
 *   const renderer = new AvatarRenderer(containerEl);
 *   await renderer.addCharacter('turing', { name: 'Alan Turing', color: '#7b68ee' });
 *   renderer.setSpeaking('turing', true);
 *   renderer.setMood('turing', 'thinking');
 */

import * as THREE from 'three';
import { TalkingHead } from 'talkinghead';

const AVATAR_URL = './avatars/dreamfinder.glb';

/**
 * Color tints applied to each character's avatar material.
 * These are blended with the base model's albedo to distinguish speakers.
 */
const TINT_INTENSITY = 0.25;

export class AvatarRenderer {
  /** @type {HTMLElement} */
  container;

  /** @type {Map<string, { head: TalkingHead, el: HTMLElement, meta: object, speaking: boolean }>} */
  characters = new Map();

  /** Character IDs in insertion order, for layout */
  order = [];

  constructor(container) {
    this.container = container;
  }

  /**
   * Add a character to the amphitheater.
   * Creates a sub-container and a TalkingHead instance with the shared GLB.
   *
   * @param {string} charId  — character key (e.g. 'turing')
   * @param {{ name: string, color: string }} meta
   */
  async addCharacter(charId, meta) {
    if (this.characters.has(charId)) return;

    // Create the DOM container for this avatar's TalkingHead canvas
    const slot = document.createElement('div');
    slot.id = `avatar-3d-${charId}`;
    slot.className = 'avatar-3d-slot';
    slot.innerHTML = `
      <div class="avatar-3d-canvas" id="avatar-canvas-${charId}"></div>
      <div class="avatar-3d-name">${meta.name}</div>
      <div class="avatar-3d-provider">${meta.provider ?? ''}</div>
    `;
    this.container.appendChild(slot);

    const canvasEl = slot.querySelector('.avatar-3d-canvas');

    // Create a TalkingHead instance for this character
    let head;
    try {
      head = new TalkingHead(canvasEl, {
        ttsEndpoint: null,
        lipsyncModules: ['en'],
        cameraView: 'upper',
      });

      await head.showAvatar({
        url: AVATAR_URL,
        avatarMood: 'neutral',
        lipsyncLang: 'en',
      });

      // Override camera to frame the face (same pattern as embodied-dreamfinder)
      this._frameFace(head, meta.color);

      // Warm resting face
      head.setBaselineValue('mouthSmileLeft', 0.15);
      head.setBaselineValue('mouthSmileRight', 0.15);

      // Apply color tint to distinguish characters
      this._applyTint(head, meta.color);

      console.log(`[AvatarRenderer] ${meta.name} loaded`);
    } catch (err) {
      console.error(`[AvatarRenderer] Failed to load ${meta.name}:`, err);
      // Fallback: show initials in the canvas element
      canvasEl.innerHTML = `
        <div style="
          width: 100%; height: 100%;
          display: flex; align-items: center; justify-content: center;
          background: linear-gradient(135deg, ${meta.color}22, ${meta.color}11);
          font-size: 2rem; color: ${meta.color}; font-family: Georgia, serif;
        ">${meta.name.split(' ').map(n => n[0]).join('')}</div>
      `;
      head = null;
    }

    this.characters.set(charId, { head, el: slot, meta, speaking: false });
    this.order.push(charId);
    this.layoutAll();
  }

  /**
   * Remove a character from the amphitheater.
   */
  removeCharacter(charId) {
    const entry = this.characters.get(charId);
    if (!entry) return;
    entry.el.remove();
    if (entry.head) {
      // TalkingHead doesn't have a dispose method, but removing
      // the DOM element kills the renderer
    }
    this.characters.delete(charId);
    this.order = this.order.filter(id => id !== charId);
    this.layoutAll();
  }

  /**
   * Set speaking state — drives simple mouth animation.
   * For MVP: we use TalkingHead's speakEmoji for a quick mouth-open
   * effect when speaking, and stop when done.
   */
  setSpeaking(charId, speaking) {
    const entry = this.characters.get(charId);
    if (!entry) return;

    entry.speaking = speaking;

    // Visual indicator on the slot
    if (speaking) {
      entry.el.classList.add('speaking');
    } else {
      entry.el.classList.remove('speaking');
    }

    if (!entry.head) return;

    if (speaking && !entry._mouthLoop) {
      // Start a mouth animation loop that cycles open/close
      entry._mouthLoop = this._startMouthLoop(entry);
    } else if (!speaking && entry._mouthLoop) {
      clearInterval(entry._mouthLoop);
      entry._mouthLoop = null;
      // Close mouth
      try {
        entry.head.setBaselineValue('jawOpen', 0);
        entry.head.setBaselineValue('mouthOpen', 0);
      } catch (_) { /* ignore */ }
    }
  }

  /**
   * Set mood on a character's TalkingHead.
   */
  setMood(charId, mood) {
    const entry = this.characters.get(charId);
    if (!entry?.head) return;
    try {
      entry.head.setMood(mood);
    } catch (_) { /* ignore if mood unsupported */ }
  }

  /**
   * Handle full avatar-state messages (speaking, mood, visemes).
   */
  handleAvatarState(state) {
    if (!state?.id) return;

    this.setSpeaking(state.id, !!state.speaking);
    if (state.mood) this.setMood(state.id, state.mood);

    // If viseme data is present, apply it directly
    if (state.visemes && this.characters.has(state.id)) {
      const entry = this.characters.get(state.id);
      if (entry.head) {
        this._applyVisemes(entry.head, state.visemes);
      }
    }
  }

  /**
   * Trigger a speaking animation for a transcript message.
   * This is a simpler path than full avatar-state — just marks speaking
   * for a duration based on text length.
   */
  triggerSpeech(charId, text) {
    this.setSpeaking(charId, true);

    // Auto-stop after estimated speech duration (rough: 80ms per char)
    const duration = Math.max(2000, Math.min(text.length * 80, 30000));
    setTimeout(() => {
      // Only stop if still speaking (might have been updated by avatar-state)
      const entry = this.characters.get(charId);
      if (entry?.speaking) {
        this.setSpeaking(charId, false);
      }
    }, duration);
  }

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------

  /**
   * Arrange all avatar slots in a semicircular amphitheater layout.
   */
  layoutAll() {
    const n = this.order.length;
    if (n === 0) return;

    const W = this.container.clientWidth || window.innerWidth;
    const H = this.container.clientHeight || window.innerHeight;

    // Slot dimensions
    const slotW = Math.min(220, W / (n + 1));
    const slotH = slotW * 1.4;

    // Semicircle parameters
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

      const el = entry.el;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.width = `${slotW}px`;
      el.style.height = `${slotH + 40}px`;

      // Size the canvas container
      const canvas = el.querySelector('.avatar-3d-canvas');
      if (canvas) {
        canvas.style.width = `${slotW}px`;
        canvas.style.height = `${slotH}px`;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Frame the camera on the avatar's face.
   */
  _frameFace(head) {
    const box = new THREE.Box3();
    head.armature.traverse((obj) => {
      if (obj.isMesh) box.expandByObject(obj);
    });
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const faceY = center.y + size.y * 0.15;
    const camZ = size.y * 2.8;
    const target = new THREE.Vector3(0, faceY, 0);
    const camPos = new THREE.Vector3(0, faceY, camZ);

    head.controls.target.copy(target);
    head.camera.position.copy(camPos);
    head.controlsEnd = target.clone();
    head.cameraEnd = camPos.clone();
    head.controlsStart = target.clone();
    head.cameraStart = camPos.clone();
    head.cameraClock = 1000;
    head.controls.update();
  }

  /**
   * Apply a color tint to distinguish characters.
   * Blends the character color into the avatar's materials.
   */
  _applyTint(head, hexColor) {
    if (!hexColor) return;
    const tint = new THREE.Color(hexColor);

    head.armature.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(mat => {
          if (mat.color) {
            // Blend tint into existing color
            const orig = mat.color.clone();
            mat.color.lerp(tint, TINT_INTENSITY);
          }
          // Add subtle emissive glow in character color
          if (mat.emissive !== undefined) {
            mat.emissive = tint.clone().multiplyScalar(0.08);
            mat.emissiveIntensity = 1.0;
          }
        });
      }
    });
  }

  /**
   * Start a simple mouth open/close loop for speaking animation.
   * Returns the interval ID.
   */
  _startMouthLoop(entry) {
    let phase = 0;
    return setInterval(() => {
      if (!entry.head) return;
      // Sinusoidal jaw movement for natural-ish mouth motion
      phase += 0.4;
      const jawOpen = 0.15 + Math.sin(phase) * 0.15 + Math.random() * 0.05;
      try {
        entry.head.setBaselineValue('jawOpen', jawOpen);
      } catch (_) { /* ignore */ }
    }, 80);
  }

  /**
   * Apply viseme weights from avatar-state data to TalkingHead blend shapes.
   */
  _applyVisemes(head, visemes) {
    // visemes is expected to be an object like { jawOpen: 0.3, mouthOpen: 0.5, ... }
    for (const [name, weight] of Object.entries(visemes)) {
      try {
        head.setBaselineValue(name, weight);
      } catch (_) { /* ignore unknown blend shapes */ }
    }
  }
}
