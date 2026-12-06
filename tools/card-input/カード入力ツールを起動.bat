@echo off
rem Starts the card-input tool (npm run input). This file is kept plain ASCII
rem on purpose: Japanese text in a .bat file is misparsed by cmd.exe here.
cd /d "%~dp0..\.."
call npm run input
if errorlevel 1 (
  echo.
  echo Failed to start. See the error above.
  pause
)
