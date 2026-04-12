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

Three ways to run, from zero keys to full voice:

### Mode 1: Zero Keys (Text + Ollama)

Run a full debate locally with **no API keys at all**. Uses Ollama for LLM and text-only mode for "voice."

```bash
# Prerequisites: Node.js 20+, Ollama running locally, LiveKit Cloud free tier
git clone https://github.com/imagineering-cc/symposium.git
cd symposium
npm install
cp .env.example .env
# Add ONLY your LiveKit credentials (free tier: https://cloud.livekit.io)

# Pull a model for Dijkstra (or override others to use Ollama too)
ollama pull llama3.1

# Terminal 1: Start the viewer
node viewer/server.js

# Terminal 2: Launch the debate (text mode is the default)
./scripts/launch-debate.sh can-machines-think
# Open http://127.0.0.1:3002
```

### Mode 2: Text + Cloud LLMs

Use cloud AI providers for higher quality reasoning, but keep text-only voice (no OpenAI Realtime key needed for voice):

```bash
# Add the API keys for the providers you want in .env:
#   ANTHROPIC_API_KEY for Turing, Godel, Wiener
#   OPENAI_API_KEY for Shannon, Lovelace (chat completions only)
#   GOOGLE_AI_API_KEY for Nash, Von Neumann

./scripts/launch-debate.sh can-machines-think text
```

### Mode 3: Full Voice

Each figure speaks with a distinct voice via OpenAI Realtime API:

```bash
# Requires OPENAI_API_KEY (for voice) plus provider keys for each figure's LLM
./scripts/launch-debate.sh can-machines-think openai-realtime
```

### Mode 4: Hosted (Watch Only)

We'll run the agents — you just watch. *(Coming soon — follow the repo for updates.)*

### Running Individual Agents

Each figure is an independent process. Run them on different machines:

```bash
# On Machine A (has ANTHROPIC_API_KEY)
./scripts/launch-agent.sh turing can-machines-think

# On Machine B (has OPENAI_API_KEY)
./scripts/launch-agent.sh shannon can-machines-think

# On Machine C (has Ollama running)
./scripts/launch-agent.sh dijkstra can-machines-think
```

They all join the same LiveKit room automatically.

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

```bash
# Required (free tier at https://cloud.livekit.io)
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret

# Voice (only needed for --voice=openai-realtime)
OPENAI_API_KEY=your-openai-key     # Also used for Shannon/Lovelace LLM

# LLM providers (only needed for figures using that provider)
ANTHROPIC_API_KEY=                  # Turing, Godel, Wiener
GOOGLE_AI_API_KEY=                  # Nash, Von Neumann
OLLAMA_URL=http://localhost:11434   # Dijkstra (default, no key needed)
```

**Minimum viable .env** (text mode + Ollama only):
```bash
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-key
LIVEKIT_API_SECRET=your-secret
```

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
