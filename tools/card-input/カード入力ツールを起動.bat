@echo off
rem Starts or opens the card-input tool. This file is kept plain ASCII
rem on purpose: Japanese text in a .bat file is misparsed by cmd.exe here.
cd /d "%~dp0..\.."
node tools/card-input/launch.mjs
if "%errorlevel%"=="10" (
  start "" "http://localhost:5174/"
  exit /b 0
)
if errorlevel 1 (
  echo.
  echo Failed to start. See the error above.
  pause
)
