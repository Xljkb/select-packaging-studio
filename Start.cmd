@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Open Select-Studio.html or read README.md.
  pause
  exit /b 1
)
node.exe preview.mjs --open
if errorlevel 1 pause
