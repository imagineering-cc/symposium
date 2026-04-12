#!/usr/bin/env bash
# Launch all agents for a debate.
#
# Usage:
#   ./scripts/launch-debate.sh can-machines-think              # text mode (default)
#   ./scripts/launch-debate.sh can-machines-think text          # text mode (explicit)
#   ./scripts/launch-debate.sh can-machines-think openai-realtime  # full voice
#
# Each agent runs as a separate background process. Kill all with Ctrl+C.

set -euo pipefail

DEBATE_ID="${1:?Usage: launch-debate.sh <debate-id> [voice-mode] [provider-preset]}"
VOICE_MODE="${2:-text}"
PROVIDER_PRESET="${3:-claude-code}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

# Parse participants from the YAML file
DEBATE_FILE="$ROOT_DIR/debates/${DEBATE_ID}.yaml"
if [[ ! -f "$DEBATE_FILE" ]]; then
  echo "Error: Debate file not found: $DEBATE_FILE"
  echo "Available debates:"
  ls "$ROOT_DIR/debates/"*.yaml 2>/dev/null | xargs -I{} basename {} .yaml | sed 's/^/  - /'
  exit 1
fi

# Extract participants using grep (portable, no yq dependency)
PARTICIPANTS=$(grep -A 20 '^participants:' "$DEBATE_FILE" | grep '^ *- ' | sed 's/^ *- //' | tr -d ' ')

echo ""
echo "  The Symposium"
echo "  ─────────────────────────────"
echo "  Debate: $DEBATE_ID"
echo "  Voice:  $VOICE_MODE"
echo "  LLM:    $PROVIDER_PRESET"
echo "  Cast:   $(echo "$PARTICIPANTS" | tr '\n' ', ' | sed 's/,$//')"
echo "  ─────────────────────────────"
echo ""

# Track PIDs for cleanup
PIDS=()

cleanup() {
  echo ""
  echo "Shutting down all agents..."
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait
  echo "All agents stopped."
}

trap cleanup EXIT INT TERM

# Launch each participant as a background process
for CHAR in $PARTICIPANTS; do
  echo "Launching $CHAR..."
  cd "$ROOT_DIR/agent"
  npx tsx src/index.ts dev --character="$CHAR" --debate="$DEBATE_ID" --voice="$VOICE_MODE" --providers="$PROVIDER_PRESET" &
  PIDS+=($!)
  sleep 1  # Stagger launches to avoid overwhelming LiveKit
done

echo ""
echo "All agents launched. Press Ctrl+C to stop."
echo "Open http://127.0.0.1:3002 to watch the debate."
echo ""

# Wait for all agents
wait
