#!/bin/bash
set -e

cd "$(dirname "$0")"
ROOT="$(pwd)"

echo ""
echo "========================================"
echo "       Claude GUI - Application Launcher"
echo "========================================"
echo ""

# check node
if ! command -v node &>/dev/null; then
    echo "[ERROR] Node.js not found. Install from https://nodejs.org"
    exit 1
fi

# install deps if needed
if [ ! -d "$ROOT/node_modules" ]; then
    echo "[1/3] Installing dependencies..."
    npm install
fi
echo "[OK] Dependencies ready."

# compile TypeScript
echo "[2/3] Compiling TypeScript..."
"$ROOT/node_modules/.bin/tsc" -p tsconfig.main.json
"$ROOT/node_modules/.bin/tsc" -p tsconfig.preload.json
echo "[OK] TypeScript compiled."

# build renderer (once)
if [ ! -f "$ROOT/dist/renderer/index.html" ]; then
    echo "[3/3] Building renderer..."
    "$ROOT/node_modules/.bin/vite" build
fi
echo "[OK] Renderer ready."

# launch
echo ""
echo "Starting Claude GUI..."
echo ""
"$ROOT/node_modules/.bin/electron" "$ROOT"
