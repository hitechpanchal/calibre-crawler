@echo off
rem ---------------------------------------------------------------------------
rem  Calibre Crawler - pick which browser opens the app
rem
rem  Lists the browsers actually installed on this computer and asks which one
rem  to use. Enter on its own keeps the Windows default browser. The choice is
rem  saved in browser.txt beside CC.bat, so the next time Calibre Crawler
rem  starts it opens in that browser.
rem ---------------------------------------------------------------------------
title Calibre Crawler - choose browser
cd /d "%~dp0"
call "%~dp0open-browser.bat" --choose
if errorlevel 1 goto :eof
rem echo. keeps an empty answer (the Windows default) an empty line instead of
rem writing "ECHO is off." into the file.
> "%~dp0browser.txt" echo.%PREVIEW_BROWSER%
echo.
if defined PREVIEW_BROWSER (
  echo   Saved: %PREVIEW_BROWSER%
) else (
  echo   Saved: Windows default browser
)
echo   Restart Calibre Crawler to use it.
echo.
pause
