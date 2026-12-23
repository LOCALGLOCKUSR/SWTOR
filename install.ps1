# Holocom installer for Windows.
#   irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex

$ErrorActionPreference = "Stop"
$Root = Join-Path $env:LOCALAPPDATA "Holocom"
$ZipUrl = "https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip"
$Zip = Join-Path $env:TEMP "Holocom-Windows.zip"

Write-Host "Telechargement de Holocom..."
Invoke-WebRequest -Uri $ZipUrl -OutFile $Zip

if (Test-Path $Root) {
  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Root*" } | Stop-Process -Force -ErrorAction SilentlyContinue
}
New-Item -ItemType Directory -Force -Path $Root | Out-Null
Expand-Archive -Path $Zip -DestinationPath $Root -Force

$Startup = Join-Path ([Environment]::GetFolderPath("Startup")) "Holocom.lnk"
if (Test-Path $Startup) { Remove-Item $Startup -Force }

$Desktop = [Environment]::GetFolderPath("Desktop")
$Shell = New-Object -ComObject WScript.Shell

$Play = $Shell.CreateShortcut((Join-Path $Desktop "Jouer a SWTOR.lnk"))
$Play.TargetPath = Join-Path $Root "Play-SWTOR.cmd"
$Play.WorkingDirectory = $Root
$Play.Description = "Lance SWTOR et Holocom"
$Play.Save()

$App = $Shell.CreateShortcut((Join-Path $Desktop "Holocom.lnk"))
$App.TargetPath = Join-Path $Root "Holocom.cmd"
$App.WorkingDirectory = $Root
$App.Description = "Ouvre Holocom"
$App.Save()

Write-Host ""
Write-Host "Holocom est installe."
Write-Host "Utilise le raccourci Jouer a SWTOR : le jeu et Holocom demarrent ensemble."
Write-Host "Holocom se ferme quand le jeu se ferme. Il ne demarre pas avec Windows."
Write-Host "Au premier lancement, colle l'identifiant Discord dans la page."
Start-Process (Join-Path $Root "Holocom.cmd")
