@echo off
title Calibre Crawler - Pack for shipping
cd /d "%~dp0"
set "PY="
call :findpy
if not defined PY goto :nopy

%PY% pack_ship.py
if errorlevel 1 pause
goto :eof

rem ---------------------------------------------------------------------------
rem  Find a real Python 3. The same careful way as CC.bat: the Store alias
rem  answers "python" but runs nothing, so each candidate must run a line first.
rem ---------------------------------------------------------------------------
:findpy
python -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python" & goto :eof
py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=py -3" & goto :eof
python3 -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python3" & goto :eof
for %%K in (
  "HKCU\SOFTWARE\Python\PythonCore"
  "HKLM\SOFTWARE\Python\PythonCore"
  "HKLM\SOFTWARE\WOW6432Node\Python\PythonCore"
) do (
  for /f "tokens=2*" %%A in ('reg query %%K /s /v ExecutablePath 2^>nul') do (
    if not defined PY if exist "%%B" (
      "%%B" -c "import sys" >nul 2>nul
      if not errorlevel 1 set "PY=%%B"
    )
  )
)
if defined PY goto :eof
set "PF86=%ProgramFiles(x86)%"
for /d %%P in ("%LOCALAPPDATA%\Programs\Python\*" "C:\Python*" "%ProgramFiles%\Python*") do (
  if not defined PY if exist "%%~P\python.exe" (
    "%%~P\python.exe" -c "import sys" >nul 2>nul
    if not errorlevel 1 set PY="%%~P\python.exe"
  )
)
if defined PY goto :eof
if defined PF86 for /d %%P in ("%PF86%\Python*") do (
  if not defined PY if exist "%%~P\python.exe" (
    "%%~P\python.exe" -c "import sys" >nul 2>nul
    if not errorlevel 1 set PY="%%~P\python.exe"
  )
)
goto :eof

rem ---------------------------------------------------------------------------
:nopy
echo.
echo   Python 3 was not found on this computer.
echo   Install it from https://www.python.org/downloads/ and tick
echo   "Add python.exe to PATH", then run this file again.
echo.
pause
