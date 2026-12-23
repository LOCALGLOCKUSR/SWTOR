@echo off
setlocal
set "ROOT=%LOCALAPPDATA%\Holocom"
set "NODE=%ROOT%\runtime\node.exe"
set "APP=%ROOT%\app"
set HOLOCOM_AUTO=1
set HOLOCOM_FOLLOW_GAME=1
set PORT=43187
set HOSTNAME=127.0.0.1

start "Holocom" /MIN "%NODE%" "%APP%\server.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:43187"
"%NODE%" "%ROOT%\launch-game.cjs"
