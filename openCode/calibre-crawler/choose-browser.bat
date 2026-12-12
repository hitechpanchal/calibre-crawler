@echo off
rem ---------------------------------------------------------------------------
rem  Calibre Crawler - pick which browser opens the app
rem
rem  Lists the browsers actually installed on this computer and asks which one
rem  to use. Enter on its own keeps the Windows default browser. The choice is
rem  saved in browser.txt beside CC.bat, so the next time Calibre Crawler
rem  starts it opens in that browser. An "app window" choice also saves its
rem  switches in browser-flags.txt: a window with no tabs, no address bar and
rem  its own profile folder in profile\.
rem ---------------------------------------------------------------------------
title Calibre Crawler - choose browser
cd /d "%~dp0"
call "%~dp0open-browser.bat" --choose
if errorlevel 1 goto :eof
rem echo. keeps an empty answer (the Windows default) an empty line instead of
rem writing "ECHO is off." into the file.
> "%~dp0browser.txt" echo.%PREVIEW_BROWSER%
> "%~dp0browser-flags.txt" echo.%PREVIEW_BROWSER_FLAGS%
echo.
if defined PREVIEW_BROWSER (
  echo   Saved: %PREVIEW_BROWSER%
) else (
  echo   Saved: Windows default browser
)
if defined PREVIEW_BROWSER_FLAGS echo   Window: app window, flags saved in browser-flags.txt
echo   Restart Calibre Crawler to use it.
echo.
pause
