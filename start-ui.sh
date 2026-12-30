#!/usr/bin/env bash
# Wameed / Quran Reels UI launcher (Linux & macOS)
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR" || exit 1

pause() {
  if [ -t 0 ]; then
    read -r -p "Press Enter to close..." _
  fi
}

if ! command -v node >/dev/null 2>&1; then
  echo "[X] Node.js (18+) is missing."
  if [ "$(uname -s)" = "Darwin" ]; then
    echo "    Install with Homebrew: brew install node"
  else
    echo "    Install from https://nodejs.org or your package manager."
  fi
  pause; exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[!] FFmpeg is missing."
  if [ "$(uname -s)" = "Darwin" ] && command -v brew >/dev/null 2>&1; then
    echo "    Installing FFmpeg via Homebrew..."
    brew install ffmpeg || { echo "[X] FFmpeg install failed."; pause; exit 1; }
  elif command -v apt >/dev/null 2>&1; then
    echo "    Installing FFmpeg via apt (needs your password)..."
    sudo apt update && sudo apt install -y ffmpeg || { echo "[X] FFmpeg install failed."; pause; exit 1; }
  else
    echo "    Please install FFmpeg (https://ffmpeg.org/download.html) and try again."
    pause; exit 1
  fi
fi

if [ ! -d node_modules/remotion ]; then
  echo "Installing packages (first time only)..."
  npm install || { echo "[X] npm install failed."; pause; exit 1; }
fi

node ui.js
pause
