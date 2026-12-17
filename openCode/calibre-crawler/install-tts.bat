@echo off
rem ---------------------------------------------------------------------------
rem  Calibre Crawler - read aloud extras
rem
rem  Installs the Python packages for the server speech engines:
rem    edge-tts   online voices (Edge TTS)
rem    piper-tts  local voices (Piper); a voice downloads on first use
rem
rem  The browser voice works without this file. Kokoro is not installed here
rem  because it needs large model files; see SHIP-README.txt.
rem ---------------------------------------------------------------------------
title Calibre Crawler - Read aloud extras
cd /d "%~dp0"
set "PY="
python -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python"
if not defined PY py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 if not defined PY set "PY=py -3"
if not defined PY python3 -c "import sys" >nul 2>nul
if not errorlevel 1 if not defined PY set "PY=python3"
if not defined PY goto :nopy

echo.
echo   Installing edge-tts and piper-tts. This needs the internet.
echo.
%PY% -m pip install --user --upgrade edge-tts piper-tts
if errorlevel 1 (
  echo.
  echo   The install did not finish. Check the internet and try again.
  pause
  exit /b 1
)
echo.
echo   Done. Edge TTS and Piper now work in Read aloud.
echo.
pause
exit /b 0

:nopy
echo.
echo   Python 3 was not found on this computer.
echo   Install it from https://www.python.org/downloads/ and tick
echo   "Add python.exe to PATH", then run this file again.
echo.
pause
exit /b 1
