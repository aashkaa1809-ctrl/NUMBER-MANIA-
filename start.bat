@echo off
cd /d "%~dp0"
if not exist "NumberManiaServer.exe" (
  echo Building NUMBER MANIA server...
  powershell -ExecutionPolicy Bypass -File "%~dp0build.ps1"
)
echo Starting NUMBER MANIA at http://localhost:3000 ...
start "" "http://localhost:3000"
NumberManiaServer.exe --port=3000
