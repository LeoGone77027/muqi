@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or later is required.
  pause
  exit /b 1
)
set "PORT=8787"
if /i "%~1"=="--no-browser" (
  node local-server.mjs
) else (
  node local-server.mjs --open
)
if errorlevel 1 pause
