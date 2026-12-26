@echo off
setlocal
title Ori
cd /d "%~dp0"
if not exist "sim_mcp\server.py" goto zipped

rem The Windows download brings its own Python in the python folder. Otherwise use the one on this computer.
rem Each one is asked for its version, because Windows has a stand-in called python that only opens the Store.
set "PY="
if exist "python\python.exe" set "PY=python\python.exe"
if not defined PY python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul && set "PY=python"
if not defined PY py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul && set "PY=py -3"
if not defined PY goto missing

echo Ori is starting. Your browser will open by itself.
echo Keep this window open while you are in the cabin, and close it when you are done.
echo.
%PY% sim_mcp\server.py --serve-only --open
goto end

:zipped
echo This has to be unzipped first.
echo Right-click the zip file, choose "Extract All", then open start-public-sim in the new folder.
goto end

:missing
echo This needs Python 3.10 or newer, and it was not found on this computer.
echo.
echo 1. Get it from https://www.python.org/downloads/
echo 2. While installing, tick "Add python.exe to PATH".
echo 3. Double-click start-public-sim again.

:end
echo.
pause
