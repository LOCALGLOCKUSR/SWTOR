# Holocom installer for Windows.
# One line:
#   irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex

$ErrorActionPreference = "Stop"
$Repo = "https://github.com/LOCALGLOCKUSR/SWTOR.git"
$Root = Join-Path $env:LOCALAPPDATA "Holocom"
$App = Join-Path $Root "app"

function Require-Command($Name, $Hint) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "$Name est introuvable. $Hint"
  }
}

Write-Host "Installation de Holocom..."

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements
  }
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
  }
}

Require-Command git "Installe Git, puis relance l'installation."
Require-Command node "Installe Node.js LTS, puis relance l'installation."
Require-Command npm "Installe Node.js LTS, puis relance l'installation."

New-Item -ItemType Directory -Force -Path $Root | Out-Null
if (Test-Path (Join-Path $App ".git")) {
  git -C $App pull --ff-only
} else {
  if (Test-Path $App) { Remove-Item -Recurse -Force $App }
  git clone --depth 1 $Repo $App
}

Push-Location $App
npm ci
npm run build
Pop-Location

$Start = Join-Path $Root "Holocom.cmd"
@"
@echo off
cd /d "$App"
set HOLOCOM_AUTO=1
start "" http://127.0.0.1:43187
npm run start
"@ | Set-Content -Encoding ASCII $Start

$Desktop = [Environment]::GetFolderPath("Desktop")
$Shortcut = Join-Path $Desktop "Holocom.lnk"
$Shell = New-Object -ComObject WScript.Shell
$Link = $Shell.CreateShortcut($Shortcut)
$Link.TargetPath = $Start
$Link.WorkingDirectory = $App
$Link.WindowStyle = 1
$Link.Description = "Presence Discord SWTOR"
$Link.Save()

$Startup = [Environment]::GetFolderPath("Startup")
Copy-Item $Shortcut (Join-Path $Startup "Holocom.lnk") -Force

Write-Host ""
Write-Host "Holocom est installe."
Write-Host "Raccourci : $Shortcut"
Write-Host "Dans SWTOR : Preferences > Journal de combat > Activer le journal de combat dans un fichier."
Write-Host "Au premier lancement, colle l'identifiant de ton application Discord dans la page."
Start-Process $Start
