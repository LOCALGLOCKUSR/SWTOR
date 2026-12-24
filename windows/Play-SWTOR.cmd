@echo off
setlocal
set "ROOT=%~dp0"
"%ROOT%\runtime\node.exe" "%ROOT%\holocom.cjs" --play
if errorlevel 1 (
  echo Holocom ou SWTOR n'a pas pu demarrer.
  pause
)
