@echo off
title Calibre Crawler - Pack for shipping
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 goto :trypy
python pack_ship.py
if errorlevel 1 pause
goto :eof
:trypy
where py >nul 2>nul
if errorlevel 1 goto :nopy
py pack_ship.py
if errorlevel 1 pause
goto :eof
:nopy
echo Python 3 was not found on PATH.
pause
