$ErrorActionPreference = "Stop"
$Root = Join-Path $env:LOCALAPPDATA "Holocom"
$Desktop = [Environment]::GetFolderPath("Desktop")
$Startup = Join-Path ([Environment]::GetFolderPath("Startup")) "Holocom.lnk"

foreach ($name in @("Holocom.lnk", "Jouer a SWTOR.lnk")) {
  $shortcut = Join-Path $Desktop $name
  if (Test-Path $shortcut) { Remove-Item $shortcut -Force }
}
if (Test-Path $Startup) { Remove-Item $Startup -Force }
if (Test-Path $Root) { Remove-Item $Root -Recurse -Force }
Write-Host "Holocom est desinstalle."
