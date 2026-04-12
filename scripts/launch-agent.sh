#!/usr/bin/env bash
# Launch a single agent for a debate.
#
# Usage: ./scripts/launch-agent.sh turing can-machines-think [provider-preset]

set -euo pipefail

CHARACTER="${1:?Usage: launch-agent.sh <character> <debate-id> [provider-preset]}"
DEBATE_ID="${2:?Usage: launch-agent.sh <character> <debate-id> [provider-preset]}"
PROVIDER_PRESET="${3:-claude-code}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

# Source .env for LiveKit credentials
if [[ -f "$ROOT_DIR/agent/.env" ]]; then
  set -a; source "$ROOT_DIR/agent/.env"; set +a
elif [[ -f "$ROOT_DIR/.env" ]]; then
  set -a; source "$ROOT_DIR/.env"; set +a
fi

export SYMPOSIUM_CHARACTER="$CHARACTER"
export SYMPOSIUM_DEBATE="$DEBATE_ID"
export SYMPOSIUM_PROVIDERS="$PROVIDER_PRESET"

exec npx tsx "$ROOT_DIR/agent/src/run-direct.ts"
