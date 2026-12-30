#!/usr/bin/env bash
# تثبيت تطبيق وميض على Linux Mint: يضيفه إلى قائمة التطبيقات (مرة واحدة)
cd "$(dirname "$(readlink -f "$0")")" || exit 1
DIR="$(pwd)"
pause() { read -r -p "Press Enter to close..." _; }

command -v node >/dev/null 2>&1 || { echo "[X] Node.js missing. Install: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs"; pause; exit 1; }
command -v ffmpeg >/dev/null 2>&1 || { echo "Installing FFmpeg (password needed)..."; sudo apt update && sudo apt install -y ffmpeg || { echo "[X] FFmpeg failed"; pause; exit 1; }; }

echo "Installing packages (first time only, a few minutes)..."
npm install || { echo "[X] npm install failed"; pause; exit 1; }

mkdir -p "$HOME/.local/share/applications"
cat > "$HOME/.local/share/applications/wameed.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Wameed - وميض
Comment=Quran reels maker
Exec="$DIR/node_modules/.bin/electron" "$DIR" --no-sandbox
Path=$DIR
Icon=$DIR/icon.png
Terminal=false
Categories=AudioVideo;Video;
DESK
chmod +x "$HOME/.local/share/applications/wameed.desktop"
update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1

echo
echo "Done! Search for 'Wameed' in the Mint menu."
echo "(Do not move or delete this folder; the app runs from it.)"
pause
