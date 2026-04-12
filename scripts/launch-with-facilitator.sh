#!/usr/bin/env bash
# Launch Dreamfinder as facilitator, then all debate participants.
#
# Usage:
#   ./scripts/launch-with-facilitator.sh can-machines-think
#   ./scripts/launch-with-facilitator.sh can-machines-think claude-code
#   ./scripts/launch-with-facilitator.sh can-machines-think claude
#
# Dreamfinder joins first, waits 3 seconds, then each agent launches.
# Kill all with Ctrl+C.

set -euo pipefail

DEBATE_ID="${1:?Usage: launch-with-facilitator.sh <debate-id> [provider-preset]}"
PROVIDER_PRESET="${2:-claude-code}"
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

# Extract participants — stop at the next top-level key (no leading spaces)
PARTICIPANTS=$(sed -n '/^participants:/,/^[a-z]/p' "$DEBATE_FILE" | grep '^ *- ' | sed 's/^ *- //' | tr -d ' ' | tr -d '"')

echo ""
echo "  The Symposium (with Dreamfinder)"
echo "  ─────────────────────────────────"
echo "  Debate:      $DEBATE_ID"
echo "  Facilitator: Dreamfinder"
echo "  LLM:         $PROVIDER_PRESET"
echo "  Cast:        $(echo "$PARTICIPANTS" | tr '\n' ', ' | sed 's/,$//')"
echo "  ─────────────────────────────────"
echo ""

PIDS=()

cleanup() {
  echo ""
  echo "Shutting down all agents..."
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null
  echo "All agents stopped."
}

trap cleanup EXIT INT TERM

# Source .env for LiveKit credentials
if [[ -f "$ROOT_DIR/agent/.env" ]]; then
  set -a; source "$ROOT_DIR/agent/.env"; set +a
elif [[ -f "$ROOT_DIR/.env" ]]; then
  set -a; source "$ROOT_DIR/.env"; set +a
fi

# --- Launch Dreamfinder first ---
echo "Launching Dreamfinder (facilitator)..."
SYMPOSIUM_DEBATE="$DEBATE_ID" \
npx tsx "$ROOT_DIR/orchestrator/src/run-orchestrator.ts" &
PIDS+=($!)

# Give Dreamfinder time to connect and set up
sleep 3

# --- Launch all debate participants ---
for CHAR in $PARTICIPANTS; do
  echo "Launching $CHAR..."
  SYMPOSIUM_CHARACTER="$CHAR" \
  SYMPOSIUM_DEBATE="$DEBATE_ID" \
  SYMPOSIUM_PROVIDERS="$PROVIDER_PRESET" \
  npx tsx "$ROOT_DIR/agent/src/run-direct.ts" &
  PIDS+=($!)
  sleep 2
done

echo ""
echo "All agents launched. Press Ctrl+C to stop."
echo "Open http://127.0.0.1:3002 to watch the debate."
echo ""

wait
