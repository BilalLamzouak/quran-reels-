#!/usr/bin/env bash
# Wameed - Make Video (Linux Mint / Ubuntu)
cd "$(dirname "$(readlink -f "$0")")" || exit 1

# ============ EDIT ONLY THIS SECTION ============
SURAH=86
FROM=1
TO=3
RECITER=alafasy
HANDLE="@your_handle"
# SCENES = black-bg (black background) or search phrases separated by | (needs PEXELS_API_KEY)
SCENES="black-bg"
# PREVIEW="--preview" for a fast half-resolution check, empty for final quality
PREVIEW=""
# Optional free Pexels key (only if SCENES uses search phrases)
export PEXELS_API_KEY=""
# ================================================

echo
echo "=== Wameed: Surah $SURAH ayat $FROM-$TO ==="
echo

pause() { read -r -p "Press Enter to close..." _; }

if ! command -v node >/dev/null 2>&1; then
  echo "[X] Node.js is missing. Install it with:"
  echo "    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs"
  pause; exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[!] FFmpeg is missing. Installing (needs your password)..."
  sudo apt update && sudo apt install -y ffmpeg || { echo "[X] FFmpeg install failed."; pause; exit 1; }
fi

if [ ! -d node_modules/remotion ]; then
  echo "[1/2] Installing packages (first time only, a few minutes)..."
  npm install || { echo "[X] npm install failed."; pause; exit 1; }
fi

echo "[2/2] Creating the video..."
if ! node make.js --surah "$SURAH" --from "$FROM" --to "$TO" --reciter "$RECITER" --handle "$HANDLE" --scenes "$SCENES" $PREVIEW; then
  echo
  echo "[X] Something failed. Copy the error above and send it to Claude."
  pause; exit 1
fi

echo
echo "=== Done! Opening the output folder ==="
xdg-open out >/dev/null 2>&1 &
pause
