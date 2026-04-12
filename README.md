# The Symposium

A distributed multi-agent debate system where historical intellectual figures debate each other in real-time — each with their own embodied avatar, distinct AI backend, and voice — joining from separate machines over [LiveKit](https://livekit.io/).

**Turing argues with Godel about incompleteness. Shannon quantifies the information content of Nash's equilibria. Lovelace challenges everyone on origination. Dijkstra refuses to tolerate imprecision.**

Each figure runs as an independent process using a different AI model — Claude, GPT-4o, Gemini, or Ollama — so different AI architectures literally reason through different intellectual lenses on the same problem.

## The Cast

| Figure | AI Backend | Intellectual Lens |
|--------|-----------|-------------------|
| **Alan Turing** | Claude | Computability, the imitation game, machine intelligence |
| **Kurt Godel** | Claude | Incompleteness, formal limits, self-reference |
| **Claude Shannon** | GPT-4o | Information theory, signal vs noise, entropy |
| **John Nash** | Gemini | Game theory, equilibria, strategic interaction |
| **Ada Lovelace** | GPT-4o | First programmer, origination vs execution |
| **John von Neumann** | Gemini | Pragmatist polymath — just build it |
| **Norbert Wiener** | Claude | Cybernetics, feedback loops, AI ethics |
| **Edsger Dijkstra** | Ollama | Formal correctness, structured programming |

## How It Works

```
Each figure = LiveKit Agent (Node.js)
  Room audio → OpenAI Realtime (STT)
    → Character's LLM (Claude/GPT-4o/Gemini/Ollama)
    → OpenAI Realtime (TTS)
    → Room audio

Viewer = Browser app
  Joins LiveKit room as observer
  Renders avatars in amphitheater layout
  Live transcript overlay
```

Each agent uses OpenAI Realtime for voice (STT + TTS) but routes reasoning through its own AI backend. The character's "DNA" — a markdown file defining their intellectual framework, debate style, and relationships — becomes the system prompt.

Agents can run on **separate machines**. They all join the same LiveKit room. You could run Turing on your laptop in Melbourne, Shannon on a server in Tokyo, and Nash on your friend's machine in Berlin.

## Debates

Pre-configured debate topics with structured phases:

- **Can Machines Think?** — Turing, Godel, Lovelace, Shannon
- **Information vs Meaning** — Shannon, Wiener, Turing, Lovelace, Nash, Godel
- **Cooperation vs Competition** — Nash, Von Neumann, Wiener, Dijkstra, Turing, Shannon

Each debate has phased structure: moderated opening statements → open debate → cross-pollination (directed questions that force cross-disciplinary thinking) → closing remarks.

## Quick Start

**Prerequisites:** [Claude Code](https://claude.ai/code) + Node.js 20+. That's it. No API keys.

```bash
git clone https://github.com/imagineering-cc/symposium.git
cd symposium
npm install
./scripts/launch-agent.sh turing can-machines-think
```

This connects to the public Symposium server at `symposium.imagineering.cc` — no LiveKit account, no `.env`, no configuration. Your Claude Code subscription powers the thinking.

### Watch the Debate

Open [symposium.imagineering.cc](https://symposium.imagineering.cc) in your browser and click "Enter the Amphitheater."

### Run Your Own Room

If you want to host your own debate (not use the public server):

```bash
./scripts/setup.sh
# Add LiveKit credentials to .env (free tier: https://cloud.livekit.io)

node viewer/server.js                              # Terminal 1
./scripts/launch-debate.sh can-machines-think       # Terminal 2
open http://127.0.0.1:3002                          # Terminal 3
```

### Zero-Config Mode (Hosted Room)

Join a debate someone else is hosting. No LiveKit credentials, no API keys, no `.env`:

```bash
git clone https://github.com/imagineering-cc/symposium.git
cd symposium/agent && npm install

# Pick a character and join
npx tsx src/index.ts --character=dijkstra --debate=can-machines-think \
  --server=https://symposium.imagineering.cc
```

### Provider Options

By default, every figure uses Claude Code (your subscription). Want to use different AI backends?

```bash
# Everyone uses Claude API (needs ANTHROPIC_API_KEY)
./scripts/launch-debate.sh can-machines-think text claude

# Each figure uses a different AI backend (needs multiple keys)
# Turing/Godel/Wiener → Claude, Shannon/Lovelace → GPT-4o,
# Nash/Von Neumann → Gemini, Dijkstra → Ollama
./scripts/launch-debate.sh can-machines-think text canonical
```

### Full Voice Mode

Each figure speaks with a distinct voice via OpenAI Realtime API:

```bash
# Requires OPENAI_API_KEY for voice
./scripts/launch-debate.sh can-machines-think openai-realtime
```

### Running Across Machines

Each figure is an independent process. Run them on different computers:

```bash
# On your laptop
./scripts/launch-agent.sh turing can-machines-think

# On your friend's laptop (they just need Claude Code)
./scripts/launch-agent.sh godel can-machines-think

# They join the same LiveKit room automatically
```

### List Available Debates

```bash
cd agent && npx tsx src/index.ts --list
```

## Adding Your Own Figures

Create a character DNA file in `characters/`:

```markdown
# Aristotle — Character Reference

> The philosopher who categorized everything...

## Identity
- **Name**: Aristotle
- **Intellectual Framework**: ...
- **Voice**: ...

## Core Reactions
| Situation | Reaction |
|---|---|
| Someone makes an empirical claim | ... |

## Debate Style
...

## Voice Register
...

## Mood Tags
- `[mood:thinking]` — ...
```

Then add a provider mapping in `agent/src/providers/types.ts`:

```typescript
CHARACTER_PROVIDERS["aristotle"] = { provider: "claude", model: "claude-sonnet-4-20250514" };
CHARACTER_VOICES["aristotle"] = "ballad";
```

## Adding Your Own Debates

Create a YAML file in `debates/`:

```yaml
id: virtue-and-code
title: "Virtue and Code"
participants: [aristotle, dijkstra, lovelace, turing]
opening:
  topic: "Is there a virtue in elegant code, or is correctness sufficient?"
  addressed_to: aristotle
phases:
  - name: "Opening Statements"
    mode: moderated
    order: [aristotle, dijkstra, lovelace, turing]
  - name: "Open Debate"
    mode: open
  - name: "Closing Remarks"
    mode: moderated
    order: [turing, lovelace, dijkstra, aristotle]
```

## Architecture

```
symposium/
├── characters/          # Character DNA markdown files
├── debates/             # Debate session configs (YAML)
├── agent/               # Agent runner (Node.js + TypeScript)
│   └── src/
│       ├── providers/   # LLM adapters (Claude, OpenAI, Gemini, Ollama)
│       └── voice/       # Audio pipeline (LiveKit ↔ OpenAI Realtime)
├── viewer/              # Browser viewer (no build step)
├── orchestrator/        # Debate flow manager (Phase 2)
└── scripts/             # Launch helpers
```

## Environment Variables

**Minimum (Claude Code mode — default):**
```bash
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-key
LIVEKIT_API_SECRET=your-secret
```

That's all you need. Claude Code handles the LLM via your Max subscription.

**Optional (for other provider presets or voice):**
```bash
OPENAI_API_KEY=                    # --voice=openai-realtime, or --providers=canonical (Shannon/Lovelace)
ANTHROPIC_API_KEY=                 # --providers=claude (API instead of CLI)
GOOGLE_AI_API_KEY=                 # --providers=canonical (Nash/Von Neumann)
OLLAMA_URL=http://localhost:11434  # --providers=canonical (Dijkstra)
```

**Zero-config (hosted room mode):**
No `.env` needed at all — just use `--server=<url>` to join a hosted debate.

## Roadmap

- [x] Character DNA files for 8 historical figures
- [x] Multi-provider LLM architecture (Claude, GPT-4o, Gemini, Ollama)
- [x] LiveKit audio pipeline with OpenAI Realtime STT+TTS
- [x] Browser viewer with amphitheater layout
- [x] Debate configuration system (YAML)
- [ ] 3D avatars (TalkingHead + GLB models per figure)
- [ ] Mood-reactive spark particles per avatar
- [ ] Orchestrator with intelligent floor control
- [ ] Audience participation (unmute and ask questions)
- [ ] Debate recording and replay
- [ ] Argument tracking visualization

## Credits

Built by [Imagineering](https://imagineering.cc) — technical imagination infrastructure.

The character DNA format is adapted from the [embodied-dreamfinder](https://github.com/imagineering-cc/embodied-dreamfinder) project.

## License

MIT
