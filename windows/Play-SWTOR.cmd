@echo off
if not exist "%~dp0Holocom.exe" (
  echo Holocom.exe est introuvable. Relance Holocom-Setup.exe.
  pause
  exit /b 1
)
start "" "%~dp0Holocom.exe" --play
