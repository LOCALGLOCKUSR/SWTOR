@echo off
setlocal
set "ROOT=%~dp0"
"%ROOT%\runtime\node.exe" "%ROOT%\holocom.cjs"
if errorlevel 1 (
  echo Holocom n'a pas pu demarrer.
  pause
)
