@echo off
rem ---------------------------------------------------------------------------
rem  Calibre Crawler - one-click setup
rem
rem  Runs install.py, which checks Python, copies the app somewhere permanent,
rem  finds the Calibre libraries, writes config.json, makes the shortcuts and
rem  offers to start the reader. No administrator rights, no registry entries.
rem
rem  Python is found the same careful way as in CC.bat: the Store alias answers
rem  "python" but runs nothing, so each candidate is asked to run a line first.
rem ---------------------------------------------------------------------------
title Calibre Crawler - setup
cd /d "%~dp0"
set "PY="
call :findpy
if not defined PY call :wingetpy
if not defined PY goto :nopy

%PY% install.py %*
if errorlevel 1 pause
goto :eof

rem ---------------------------------------------------------------------------
:findpy
python -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python" & goto :eof
py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=py -3" & goto :eof
python3 -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python3" & goto :eof
rem Not on PATH. Python writes its own location to the registry when it
rem installs, so ask Windows rather than guessing folder names: the guesses
rem below miss C:\Python and D:\Python312, and a "Program Files (x86)" path
rem inside a for set breaks the parse (it did, silently, for a long time).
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
rem  No Python: install it, then look again. winget ships with Windows 10/11,
rem  so this is the one prerequisite setup can fetch for itself. User scope
rem  needs no administrator prompt; if that is refused, the machine-wide
rem  install asks for one, which is Windows doing the asking, not us.
:wingetpy
where winget >nul 2>nul
if errorlevel 1 goto :eof
echo.
echo   Python 3 is not on this computer yet - installing it with winget.
echo   This can take a few minutes and needs the internet.
echo.
winget install --id Python.Python.3.12 -e --source winget --scope user --accept-package-agreements --accept-source-agreements --disable-interactivity --silent
rem The installer can still be writing files when winget returns.
ping -n 4 127.0.0.1 >nul
call :findpy
if defined PY goto :eof
winget install --id Python.Python.3.12 -e --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity --silent
ping -n 4 127.0.0.1 >nul
call :findpy
goto :eof

rem ---------------------------------------------------------------------------
:nopy
echo.
echo   Python 3 was not found, and could not be installed automatically.
echo.
echo   Install it from https://www.python.org/downloads/ and tick
echo   "Add python.exe to PATH" during setup, then run this file again.
echo.
echo   If double-clicking opens the Microsoft Store instead, switch off the
echo   "python" alias in Settings, Apps, Advanced app execution aliases.
echo.
start "" https://www.python.org/downloads/
echo   The download page is opening in your browser. Run this file again
echo   once Python is installed.
echo.
pause
