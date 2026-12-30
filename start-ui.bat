@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 ( echo [X] Install Node.js from https://nodejs.org then run again. & pause & exit /b 1 )
where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [!] Installing FFmpeg with winget...
  winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
  echo Close this window and run start-ui.bat again.
  pause & exit /b 1
)
if not exist "node_modules\remotion" ( call npm install || ( echo [X] npm install failed. & pause & exit /b 1 ) )
node ui.js
pause
