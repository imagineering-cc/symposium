#!/usr/bin/env bash
# Launch a single agent for a debate.
#
# Usage: ./scripts/launch-agent.sh turing can-machines-think

set -euo pipefail

CHARACTER="${1:?Usage: launch-agent.sh <character> <debate-id>}"
DEBATE_ID="${2:?Usage: launch-agent.sh <character> <debate-id>}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$ROOT_DIR/agent"
exec npx tsx src/index.ts dev --character="$CHARACTER" --debate="$DEBATE_ID"
