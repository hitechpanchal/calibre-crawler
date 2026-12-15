@echo off
rem ---------------------------------------------------------------------------
rem  Moon+ Reader sync for every book in the library
rem
rem  Run this after Moon+ Reader Pro has synced to Dropbox. CC.bat also calls
rem  it with --quiet each time the reader starts. It reads every .an file in
rem  the Moon+ Cache folder, finds the book with the same file name in the
rem  library, and brings in:
rem      highlights   of the book
rem      bookmarks    of the page, as folds
rem      saved place  from the .po file, with the words of the .an mark there
rem  myfile.txt (Share, Export notes, Plain text) adds notes for its own book.
rem
rem  A mark that is already in this reader is skipped, so it is safe to run
rem  again and again. Nothing is deleted.
rem ---------------------------------------------------------------------------
cd /d "%~dp0"
setlocal EnableDelayedExpansion

set "MOON=%USERPROFILE%\Dropbox\Apps\Books\.Moon+"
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

if not exist "%MOON%\Cache" if not exist "%MOON%\myfile.txt" goto :nofiles
set ARGS=--all --moon-dir "%MOON%"
rem dropbox-force.txt turns on a Dropbox restart before the import, so new
rem Moon+ files come from the cloud at once. Delete it to turn this off.
if exist "%~dp0dropbox-force.txt" set ARGS=!ARGS! --dropbox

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
