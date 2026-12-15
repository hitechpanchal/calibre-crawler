@echo off
rem ---------------------------------------------------------------------------
rem  Moon+ Reader sync for one book
rem
rem  Run this after Moon+ Reader Pro has synced to Dropbox. CC.bat also calls
rem  it with --quiet each time the reader starts. It brings in:
rem      myfile.txt   the highlights of the text export
rem      .an file     the bookmarks, as folds on the page
rem
rem  A mark that is already in this reader is skipped, so it is safe to run
rem  again and again. Nothing is deleted.
rem
rem  To use it on another book, change KEY and BOOK below.
rem ---------------------------------------------------------------------------
cd /d "%~dp0"
setlocal EnableDelayedExpansion

set "MOON=%USERPROFILE%\Dropbox\Apps\Books\.Moon+"
set "KEY=b0c11b:1360"
set "BOOK=%MOON%\Cache\Three Blind Mice and Other Stor - Agatha Christie.epub.an"
set "QUIET="
if /i "%~1"=="--quiet" set "QUIET=1"
if not defined QUIET title Moon+ Reader sync

if not exist "%MOON%" goto :nofolder

rem CC.bat passes the Python it found. Run alone, find one that really runs:
rem the Microsoft Store alias on PATH opens the Store instead of running, so
rem each name is asked to run a line first.
if defined PY goto :havepy
python -c "import sys" >nul 2>nul && set "PY=python"
if not defined PY py -3 -c "import sys" >nul 2>nul && set "PY=py -3"
if not defined PY goto :nopy
:havepy

set "ARGS=--key %KEY%"
rem dropbox-force.txt turns on a Dropbox restart before the import, so new
rem Moon+ files come from the cloud at once. Delete it to turn this off.
if not exist "%~dp0dropbox-force.txt" goto :nodropbox
set ARGS=!ARGS! --dropbox --moon-dir "%MOON%"
:nodropbox
if exist "%MOON%\myfile.txt" set ARGS=!ARGS! --file "%MOON%\myfile.txt"
if exist "%BOOK%" set ARGS=!ARGS! --annotations "%BOOK%"
if "!ARGS!"=="--key %KEY%" goto :nofiles

echo.
!PY! moon_import.py !ARGS!
set "CODE=%ERRORLEVEL%"
echo.
if not "%CODE%"=="0" echo Some marks were not found. See the lines above.
if defined QUIET exit /b %CODE%
echo Done.
pause
exit /b %CODE%

:nofolder
echo.
echo Cannot find the Moon+ folder:
echo     %MOON%
echo Open Moon+ Reader Pro, sync it with Dropbox, and try again.
echo.
if not defined QUIET pause
exit /b 1

:nofiles
echo.
echo No Moon+ files found in:
echo     %MOON%
echo Open Moon+ Reader Pro, sync it with Dropbox, and try again.
echo.
if not defined QUIET pause
exit /b 1

:nopy
echo.
echo Python 3 was not found on this computer.
echo Install it from python.org and tick "Add python.exe to PATH".
echo.
if not defined QUIET pause
exit /b 1
