#!/usr/bin/env bash
# One-time setup for The Symposium.
#
# Usage: ./scripts/setup.sh
#
# This script:
# 1. Installs npm dependencies
# 2. Downloads the placeholder avatar GLB (Dreamfinder model)
# 3. Copies .env.example to .env if no .env exists
# 4. Reminds you to add LiveKit credentials

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$ROOT_DIR"

echo ""
echo "  The Symposium — Setup"
echo "  ─────────────────────────────"
echo ""

# 1. Install dependencies
echo "Installing dependencies..."
npm install --silent
echo "  Done."

# 2. Download placeholder avatar GLB
AVATAR_DIR="$ROOT_DIR/viewer/avatars"
GLB_FILE="$AVATAR_DIR/dreamfinder.glb"

if [[ ! -f "$GLB_FILE" ]]; then
  echo ""
  echo "Downloading placeholder avatar model..."
  mkdir -p "$AVATAR_DIR"

  # Try to copy from sibling embodied-dreamfinder repo first (faster, local)
  SIBLING_GLB="$ROOT_DIR/../embodied-dreamfinder/Meshy_AI_Stylized_cartoon_wiza_0401000214_texture.glb"
  if [[ -f "$SIBLING_GLB" ]]; then
    cp "$SIBLING_GLB" "$GLB_FILE"
    echo "  Copied from embodied-dreamfinder (local)."
  else
    echo "  No local model found. 3D avatars will use fallback rendering."
    echo "  To enable 3D avatars, place a TalkingHead-compatible GLB at:"
    echo "    $GLB_FILE"
  fi
else
  echo "Avatar model already exists."
fi

# 3. Create .env if needed
if [[ ! -f "$ROOT_DIR/.env" ]]; then
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
  echo ""
  echo "Created .env from .env.example."
  echo ""
  echo "  ⚠  You need to add LiveKit credentials to .env"
  echo ""
  echo "  1. Go to https://cloud.livekit.io (free tier)"
  echo "  2. Create a project"
  echo "  3. Copy the URL, API Key, and API Secret into .env"
  echo ""
else
  echo ".env already exists."
fi

# Copy .env to subdirectories
for dir in agent viewer orchestrator; do
  if [[ -d "$ROOT_DIR/$dir" ]]; then
    cp "$ROOT_DIR/.env" "$ROOT_DIR/$dir/.env" 2>/dev/null || true
  fi
done

echo ""
echo "  Setup complete!"
echo ""
echo "  Next steps:"
echo "    1. Add LiveKit credentials to .env (if not done)"
echo "    2. Start the viewer:  node viewer/server.js"
echo "    3. Launch a debate:   ./scripts/launch-debate.sh can-machines-think"
echo "    4. Open browser:      http://127.0.0.1:3002"
echo ""
echo "  ─────────────────────────────"
echo ""
