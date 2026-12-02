@echo off
rem ===========================================================================
rem  open-browser.bat - one place that decides which browser a preview opens in
rem
rem  The launchers in this folder call this instead of "start http://...".
rem  It lists the browsers actually installed on this computer and asks which
rem  one to use. Enter on its own picks the Windows default browser.
rem
rem    call "%~dp0open-browser.bat" "http://127.0.0.1:4321"   ask, then open
rem    call "%~dp0open-browser.bat" --choose                  ask only, no open
rem    call "%~dp0open-browser.bat" --open URL [seconds]      no asking
rem
rem  --choose sets BROWSER_EXE in the caller ("" = Windows default) and exports
rem  PREVIEW_BROWSER, which the Python apps here read. That lets a launcher ask
rem  first and open the page a few seconds later, once the server is up.
rem
rem  Skip the question for one run:
rem    set PREVIEW_BROWSER=default
rem    set PREVIEW_BROWSER=D:\path\to\another-browser.exe
rem ===========================================================================

if /i "%~1"=="--choose" goto :ob_choose_only
if /i "%~1"=="--open" goto :ob_open_only

set "OPEN_URL=%~1"
if "%OPEN_URL%"=="" goto :ob_usage
call :ob_pick_browser
if defined OB_FAIL exit /b 1
goto :ob_launch

:ob_choose_only
call :ob_pick_browser
if defined OB_FAIL exit /b 1
exit /b 0

:ob_open_only
set "OPEN_URL=%~2"
set "OPEN_DELAY=%~3"
if "%OPEN_URL%"=="" goto :ob_usage
if not defined BROWSER_EXE if defined PREVIEW_BROWSER if /i not "%PREVIEW_BROWSER%"=="default" set "BROWSER_EXE=%PREVIEW_BROWSER%"
goto :ob_launch

:ob_launch
rem a start/cmd/call chain can arrive as ""http://..."" - drop stray quotes
set "OPEN_URL=%OPEN_URL:"=%"
if defined OPEN_DELAY call :ob_wait %OPEN_DELAY%
if defined BROWSER_EXE (
  start "" "%BROWSER_EXE%" "%OPEN_URL%"
) else (
  start "" "%OPEN_URL%"
)
exit /b 0

:ob_usage
echo Usage: open-browser.bat "http://localhost:PORT"
echo        open-browser.bat --choose
echo        open-browser.bat --open "http://localhost:PORT" [delay-seconds]
exit /b 2

rem ---------------------------------------------------------------------------
rem  Ask. Leaves the answer in BROWSER_EXE / BROWSER_NAME / PREVIEW_BROWSER.
rem ---------------------------------------------------------------------------
:ob_pick_browser
set "OB_FAIL="
set "BROWSER_EXE="
set "BROWSER_NAME=Windows default browser"

if defined PREVIEW_BROWSER goto :ob_env_pick

call :ob_find OB_CHROME chrome.exe "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe"
call :ob_find OB_EDGE msedge.exe "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
call :ob_find OB_BRAVE brave.exe "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe" "%ProgramFiles(x86)%\BraveSoftware\Brave-Browser\Application\brave.exe" "%LocalAppData%\BraveSoftware\Brave-Browser\Application\brave.exe"
call :ob_find OB_FIREFOX firefox.exe "%ProgramFiles%\Mozilla Firefox\firefox.exe" "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe"

:ob_menu
echo.
echo   Which browser should the preview open in?
echo.
call :ob_row 1 "Google Chrome" OB_CHROME
call :ob_row 2 "Microsoft Edge" OB_EDGE
call :ob_row 3 "Brave" OB_BRAVE
call :ob_row 4 "Firefox" OB_FIREFOX
echo     5  Windows default browser
echo     6  Other browser - type its .exe path
echo.
set "OB_PICK="
set /p "OB_PICK=  Choice [1-6, Enter = 5]: "
if not defined OB_PICK set "OB_PICK=5"

if "%OB_PICK%"=="1" (
  call :ob_use OB_CHROME "Google Chrome"
  if errorlevel 1 goto :ob_menu
)
if "%OB_PICK%"=="2" (
  call :ob_use OB_EDGE "Microsoft Edge"
  if errorlevel 1 goto :ob_menu
)
if "%OB_PICK%"=="3" (
  call :ob_use OB_BRAVE "Brave"
  if errorlevel 1 goto :ob_menu
)
if "%OB_PICK%"=="4" (
  call :ob_use OB_FIREFOX "Firefox"
  if errorlevel 1 goto :ob_menu
)
if "%OB_PICK%"=="6" goto :ob_other

if not "%OB_PICK%"=="1" if not "%OB_PICK%"=="2" if not "%OB_PICK%"=="3" if not "%OB_PICK%"=="4" if not "%OB_PICK%"=="5" (
  echo   Please type a number from 1 to 6.
  goto :ob_menu
)

:ob_picked
echo.
echo   Opening in %BROWSER_NAME%.
set "PREVIEW_BROWSER=%BROWSER_EXE%"
goto :eof

:ob_other
set "OB_OTHER="
set /p "OB_OTHER=  Full path to the browser .exe (blank = back to the menu): "
if not defined OB_OTHER goto :ob_menu
if not exist "%OB_OTHER%" (
  echo   There is no file at "%OB_OTHER%".
  goto :ob_other
)
set "BROWSER_EXE=%OB_OTHER%"
set "BROWSER_NAME=%OB_OTHER%"
set "PREVIEW_BROWSER=%OB_OTHER%"
goto :ob_picked

:ob_env_pick
if /i "%PREVIEW_BROWSER%"=="default" goto :ob_env_default
if not exist "%PREVIEW_BROWSER%" (
  echo.
  echo   PREVIEW_BROWSER points at "%PREVIEW_BROWSER%", which does not exist.
  echo   Clear it with:  set PREVIEW_BROWSER=
  set "OB_FAIL=1"
  exit /b 1
)
set "BROWSER_EXE=%PREVIEW_BROWSER%"
set "BROWSER_NAME=%PREVIEW_BROWSER%"
goto :eof

:ob_env_default
set "BROWSER_EXE="
set "BROWSER_NAME=Windows default browser"
set "PREVIEW_BROWSER="
goto :eof

rem ---------------------------------------------------------------------------
rem  Helpers
rem ---------------------------------------------------------------------------
:ob_row
rem %1 = number, %2 = name, %3 = variable holding that browser's exe path
if defined %~3 (echo      %~1  %~2) else (echo      %~1  %~2  [not installed])
goto :eof

:ob_use
rem %1 = variable holding the exe path, %2 = name shown to the user
if not defined %~1 (
  echo   %~2 was not found on this computer - pick another one.
  exit /b 1
)
call set "BROWSER_EXE=%%%~1%%"
set "BROWSER_NAME=%~2"
exit /b 0

:ob_find
rem %1 = variable to fill, %2 = exe name for the PATH lookup, %3... = paths
set "OB_TARGET=%~1"
set "OB_FNAME=%~2"
set "%OB_TARGET%="
shift
shift

:ob_find_loop
if "%~1"=="" goto :ob_find_path
if not defined %OB_TARGET% if exist "%~1" set "%OB_TARGET%=%~1"
shift
goto :ob_find_loop

:ob_find_path
if defined %OB_TARGET% goto :eof
rem also accept a copy that lives on PATH (brave.exe, firefox.exe, ...)
for /f "delims=" %%P in ('where %OB_FNAME% 2^>nul') do if not defined %OB_TARGET% set "%OB_TARGET%=%%P"
goto :eof

:ob_wait
rem ping is the delay: no quoting problems and it works on every Windows build
ping -n %~1 127.0.0.1 >nul
goto :eof
