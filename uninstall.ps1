$ErrorActionPreference = "Stop"
$Root = Join-Path $env:LOCALAPPDATA "Holocom"
$Desktop = [Environment]::GetFolderPath("Desktop")
$Startup = Join-Path ([Environment]::GetFolderPath("Startup")) "Holocom.lnk"
$Uninstaller = Join-Path $Root "unins000.exe"

Get-Process -Name Holocom, node -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -like "$Root*" } |
  Stop-Process -Force -ErrorAction SilentlyContinue

if (Test-Path $Uninstaller) {
  Start-Process -FilePath $Uninstaller -ArgumentList "/VERYSILENT", "/NORESTART" -Wait
}

foreach ($name in @("Holocom.lnk", "Play SWTOR.lnk", "Jouer a SWTOR.lnk", "Jouer à SWTOR.lnk")) {
  $shortcut = Join-Path $Desktop $name
  if (Test-Path $shortcut) { Remove-Item $shortcut -Force }
}
if (Test-Path $Startup) { Remove-Item $Startup -Force }
if (Test-Path $Root) { Remove-Item $Root -Recurse -Force }
Write-Host "Holocom has been uninstalled."
