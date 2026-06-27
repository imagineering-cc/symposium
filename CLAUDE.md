# The Symposium

> Distributed multi-agent debate system where historical intellectual figures
> debate each other in real-time, each embodied as a 3D avatar with voice,
> running on separate machines and joining via LiveKit.

**Parent org**: [Imagineering](https://github.com/imagineering-cc)
**Sibling**: [embodied-dreamfinder](../embodied-dreamfinder/) (single-avatar voice agent)

## Architecture

```
Each figure = LiveKit Agent (Node.js)
  Room audio → STT → LLM (character-specific) → TTS → Room audio
  + publishes avatar state (visemes, mood) on data channels

Viewer = Browser app (no build step)
  Joins LiveKit room as observer
  Renders N TalkingHead avatars in amphitheater layout
  Drives lip sync from avatar-state data channel messages
```

Each figure uses a **different AI backend** — Claude, GPT-4o Realtime, Gemini,
or Ollama — so different AI architectures literally reason through different
intellectual lenses.

## Tech Stack

| Layer            | Technology                                              |
| ---------------- | ------------------------------------------------------- |
| Agent runtime    | Node.js + TypeScript, `@livekit/agents`, `@livekit/rtc-node` |
| LLM providers    | Claude (`@anthropic-ai/sdk`), OpenAI Realtime (`ws`), Gemini, Ollama |
| Voice pipeline   | OpenAI Realtime API for STT+TTS (all agents use this for voice) |
| Avatar rendering | TalkingHead (Three.js, GLB) + HeadAudio ML visemes      |
| Particles        | Spark system from embodied-dreamfinder (per-avatar)      |
| Viewer           | Vanilla HTML/JS, ES modules from CDN, no build step      |
| Transport        | LiveKit Cloud (WebRTC)                                   |

## Project Structure

```
characters/          # Character DNA markdown (one per figure)
debates/             # Debate session configs (YAML)
agent/               # Agent runner (Node.js + TypeScript)
  src/
    index.ts         # CLI entry: --character=turing --debate=can-machines-think
    symposium-agent.ts
    floor-manager.ts
    avatar-publisher.ts
    character-loader.ts
    debate-loader.ts
    providers/       # LLM provider adapters (Claude, OpenAI, Gemini, Ollama)
    voice/           # Audio pipeline (LiveKit ↔ OpenAI Realtime bridge)
viewer/              # Browser viewer (no build step)
orchestrator/        # Debate flow manager
scripts/             # Launch helpers
```

## Development

```bash
# Install all workspaces
npm install

# Run a single agent
npx tsx agent/src/index.ts --character=turing --debate=can-machines-think

# Run the viewer
node viewer/server.js
# Open http://127.0.0.1:3002

# Launch a full debate (all participants)
./scripts/launch-debate.sh can-machines-think
```

## Environment Variables

```bash
# LiveKit
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

# AI Providers (only needed for agents using that provider)
OPENAI_API_KEY=        # OpenAI Realtime (voice) + GPT-4o (LLM for Shannon/Lovelace)
ANTHROPIC_API_KEY=     # Claude (LLM for Turing/Godel/Wiener)
GOOGLE_AI_API_KEY=     # Gemini (LLM for Nash/Von Neumann)
OLLAMA_URL=            # Ollama (LLM for Dijkstra, default http://localhost:11434)
```

## Character DNA Format

Each character file in `characters/` follows the pattern from
`embodied-dreamfinder/dreamfinder-character.md`:

- **Identity**: name, intellectual framework, known contributions
- **Core Reactions**: how they respond to specific debate situations
- **Debate Style**: aggressive, methodical, Socratic, etc.
- **Voice Register**: how they speak (terse, ornate, mathematical, etc.)
- **Relationships**: how they relate to other figures in the cast
- **Anti-patterns**: what they would never say or do

### Adding a character is just a file (self-serve)

A new figure needs **only** a `characters/<id>.md` file — no edits to any TS
map. The agent runtime resolves a character's voice and LLM backend through
resolvers (`resolveProviderConfig` / `resolveVoice` in `agent/src/providers/types.ts`)
with this precedence: **curated preset entry → file frontmatter → zero-key
default** (`claude-code`, i.e. your Claude Max subscription, no API key).

Declare voice/backend in an optional YAML frontmatter block at the top of the
character file:

```markdown
---
voice: sage              # OpenAI TTS voice (optional; defaults to alloy)
provider: claude-code    # optional; omit for the zero-key default
---
# Svante Arrhenius — Character Reference
...
```

Then add the id to a debate's `participants:` list and it joins. The original
eight figures are still pinned via the `PROVIDER_PRESETS` / `CHARACTER_VOICES`
maps — add a map entry only to pin a character to a specific backend under a
named preset (e.g. `canonical`). The `characters/` climate cast (Arrhenius,
Keeling, Meadows, Lovelock, Ostrom, Maathai) are the worked example: file-only,
no map entries.

## Coding Rules

- No build step for the viewer. ES modules from CDN via importmap.
- Agent code is TypeScript, compiled with `tsc` or run with `tsx`.
- Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`
- PR-based workflow.

## Key Design Decisions

1. **OpenAI Realtime for all voice** — even Claude-backed agents use OpenAI
   Realtime for STT+TTS. The LLM call is separated from voice: STT produces
   text, text goes to the agent's LLM, response text goes back to OpenAI
   Realtime for TTS. This gives sub-second voice latency.

2. **Floor control via data channels** — orchestrator publishes floor state on
   `debate-control` topic. Agents check before speaking. Three modes: open
   (jitter-based), addressed (named figure priority), moderated (assigned).

3. **Avatar state via data channels** — each agent publishes viseme weights +
   mood on `avatar-state` topic at ~15fps. Viewer drives TalkingHead instances
   from these messages instead of local audio analysis.

4. **Character DNA as markdown** — not YAML/JSON config. Behavioral exemplars
   and intellectual frameworks that become the LLM system prompt.
