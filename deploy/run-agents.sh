#!/usr/bin/env bash
# Launch the persistent debate cast as direct-mode LiveKit agents.
#
# Each figure runs as its own `run-direct.ts` process (worker/dispatch mode is
# incompatible with the high-latency claude-code provider). Agents are
# audience-gated in run-direct.ts, so they idle silently until a viewer joins.
#
# If any agent exits, the script exits too, so Docker's `restart: unless-stopped`
# brings the whole cast back cleanly.
set -euo pipefail

DEBATE_ID="${SYMPOSIUM_DEBATE:-can-machines-think}"
# Default cast matches the viewer's default dispatch (turing,godel,lovelace,shannon).
CAST="${SYMPOSIUM_CAST:-turing,godel,lovelace,shannon}"
export SYMPOSIUM_PROVIDERS="${SYMPOSIUM_PROVIDERS:-claude-code}"
export SYMPOSIUM_VOICE="${SYMPOSIUM_VOICE:-text}"
export SYMPOSIUM_DEBATE="$DEBATE_ID"

echo "  The Symposium — persistent cast"
echo "  ─────────────────────────────"
echo "  Debate:   $DEBATE_ID"
echo "  Cast:     $CAST"
echo "  Provider: $SYMPOSIUM_PROVIDERS"
echo "  Voice:    $SYMPOSIUM_VOICE"
echo "  ─────────────────────────────"

pids=()
IFS=',' read -ra CHARACTERS <<< "$CAST"
for char in "${CHARACTERS[@]}"; do
  char="$(echo "$char" | tr -d '[:space:]')"
  [ -z "$char" ] && continue
  echo "  → launching $char"
  SYMPOSIUM_CHARACTER="$char" npx tsx agent/src/run-direct.ts &
  pids+=("$!")
done

# Exit as soon as any agent dies → Docker restarts the container (whole cast).
wait -n "${pids[@]}"
echo "An agent process exited — bringing the cast down for restart."
kill "${pids[@]}" 2>/dev/null || true
exit 1
