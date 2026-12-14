@echo off
chcp 65001 >nul
title TieBiao File Manager - Local Panel
cd /d "%~dp0"
setlocal

rem ---- Locate Node.js (it may not be in the system PATH) ----
set "NODE_EXE="
for /f "delims=" %%N in ('where node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%N"
if not defined NODE_EXE if exist "%~dp0_panel\runtime\node.exe" set "NODE_EXE=%~dp0_panel\runtime\node.exe"
if not defined NODE_EXE (
  for /d %%V in ("%USERPROFILE%\.workbuddy\binaries\node\versions\*") do (
    if not defined NODE_EXE if exist "%%V\node.exe" set "NODE_EXE=%%V\node.exe"
  )
)
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"

if /i "%~1"=="--check" (
  if defined NODE_EXE (echo NODE_EXE=%NODE_EXE%) else (echo NODE_EXE=NOT_FOUND)
  exit /b 0
)

if not defined NODE_EXE (
  echo.
  echo   [ERROR] Node.js not found.
  echo   This panel needs Node.js 18 or newer.
  echo   Fix option 1: install Node.js from https://nodejs.org
  echo   Fix option 2: copy node.exe to:
  echo                 %~dp0_panel\runtime\node.exe
  echo.
  pause
  exit /b 1
)

rem ---- If the service is already running, just open the browser ----
netstat -ano | findstr ":8777" | findstr "LISTENING" >nul 2>nul
if %errorlevel%==0 (
  echo   Service is already running. Opening http://127.0.0.1:8777/
  start "" "http://127.0.0.1:8777/"
  exit /b 0
)

echo.
echo   Node: %NODE_EXE%
echo   Starting local file manager, please keep this window open...
echo   Open in browser: http://127.0.0.1:8777/
echo.
"%NODE_EXE%" "_panel\server.js"
echo.
echo   The service has stopped. Press any key to close this window.
pause >nul
