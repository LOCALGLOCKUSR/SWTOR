@echo off
if not exist "%~dp0Holocom.exe" (
  echo Holocom.exe was not found. Run Holocom-Setup.exe again.
  pause
  exit /b 1
)
start "" "%~dp0Holocom.exe" --play
