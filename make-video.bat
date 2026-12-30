@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Wameed - Make Video

rem ============ EDIT ONLY THIS SECTION ============
set "SURAH=86"
set "FROM=1"
set "TO=3"
set "RECITER=alafasy"
set "HANDLE=@your_handle"
rem SCENES = black-bg (black background) or search phrases separated by | (needs PEXELS_API_KEY)
set "SCENES=black-bg"
rem Put PREVIEW=--preview for a fast half-resolution check, leave empty for final quality
set "PREVIEW="
rem Optional: your free Pexels key (only if SCENES uses search phrases)
set "PEXELS_API_KEY="
rem ================================================

echo.
echo === Wameed: Surah %SURAH% ayat %FROM%-%TO% ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js is not installed. Install it from https://nodejs.org ^(LTS^) then run this file again.
  pause
  exit /b 1
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [!] FFmpeg not found. Trying to install it with winget...
  winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
  echo.
  echo [!] Close this window and double-click make-video.bat again so Windows sees FFmpeg.
  pause
  exit /b 1
)

if not exist "node_modules\remotion" (
  echo [1/2] Installing packages ^(first time only, a few minutes^)...
  call npm install
  if errorlevel 1 (
    echo [X] npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo [2/2] Creating the video...
node make.js --surah %SURAH% --from %FROM% --to %TO% --reciter %RECITER% --handle "%HANDLE%" --scenes "%SCENES%" %PREVIEW%
if errorlevel 1 (
  echo.
  echo [X] Something failed. Copy the error message above and send it to Claude.
  pause
  exit /b 1
)

echo.
echo === Done! Opening the output folder ===
start "" "%~dp0out"
pause
