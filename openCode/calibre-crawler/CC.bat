@echo off
rem ---------------------------------------------------------------------------
rem  Calibre Crawler - launcher
rem
rem  Finds a real Python 3 first. A "python.exe" in WindowsApps is only the
rem  Microsoft Store alias: it sits on PATH but opens the Store instead of
rem  running anything, so a plain "where python" says yes when the answer is no.
rem  Every candidate is therefore asked to run a line of Python before it is used.
rem
rem  It asks nothing. The page opens in the browser picked last time (browser.txt)
rem  or in the Windows default. An app-window choice also leaves its switches in
rem  browser-flags.txt. To choose one:
rem
rem      CC.bat --choose-browser
rem ---------------------------------------------------------------------------
title Calibre Crawler
cd /d "%~dp0"
set "PY="
call :findpy
if not defined PY call :wingetpy
if not defined PY goto :nopy

if /i "%~1"=="--choose-browser" goto :pickbrowser
goto :usebrowser

:pickbrowser
call "%~dp0open-browser.bat" --choose
rem echo. keeps an empty answer (the Windows default) an empty line instead of
rem writing "ECHO is off." into the file.
>"%~dp0browser.txt" echo.%PREVIEW_BROWSER%
>"%~dp0browser-flags.txt" echo.%PREVIEW_BROWSER_FLAGS%
shift

:usebrowser
if defined PREVIEW_BROWSER goto :run
if not exist "%~dp0browser.txt" goto :run
for /f "usebackq delims=" %%B in ("%~dp0browser.txt") do set "PREVIEW_BROWSER=%%B"
if not exist "%~dp0browser-flags.txt" goto :run
for /f "usebackq delims=" %%F in ("%~dp0browser-flags.txt") do set "PREVIEW_BROWSER_FLAGS=%%F"

:run
rem Bring in new Moon+ Reader highlights and bookmarks before the book opens.
rem A problem here does not stop the server from starting.
call "%~dp0Moon-Sync.bat" --quiet
%PY% server.py --open %*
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
rem  No Python: install it with winget (it ships with Windows 10/11) and look
rem  again. User scope asks for no administrator rights; if that is refused,
rem  the machine-wide install shows the Windows prompt instead.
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
echo   The download page is opening in your browser.
echo.
pause
