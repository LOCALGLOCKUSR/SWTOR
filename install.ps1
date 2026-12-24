# Holocom installer for Windows.
#   irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex

$ErrorActionPreference = "Stop"
$Root = Join-Path $env:LOCALAPPDATA "Holocom"
$SetupUrl = "https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Setup.exe"
$ZipUrl = "https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip"

function Stop-Holocom {
  Get-Process -Name Holocom, node -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like "$Root*" } |
    Stop-Process -Force -ErrorAction SilentlyContinue
}

function Write-HolocomShortcuts {
  $Desktop = [Environment]::GetFolderPath("Desktop")
  $Shell = New-Object -ComObject WScript.Shell
  $Icon = Join-Path $Root "Holocom.exe"
  $Previous = Join-Path $Desktop "Jouer a SWTOR.lnk"
  if (Test-Path $Previous) { Remove-Item $Previous -Force }

  $Play = $Shell.CreateShortcut((Join-Path $Desktop "Jouer à SWTOR.lnk"))
  $Play.TargetPath = $Icon
  $Play.Arguments = "--play"
  $Play.WorkingDirectory = $Root
  $Play.IconLocation = "$Icon,0"
  $Play.Description = "Lance SWTOR et Holocom"
  $Play.Save()

  $App = $Shell.CreateShortcut((Join-Path $Desktop "Holocom.lnk"))
  $App.TargetPath = $Icon
  $App.WorkingDirectory = $Root
  $App.IconLocation = "$Icon,0"
  $App.Description = "Ouvre Holocom"
  $App.Save()
}

function Install-FromZip {
  $Zip = Join-Path $env:TEMP "Holocom-Windows.zip"
  $Stage = Join-Path $env:TEMP "Holocom-install"
  Write-Host "Téléchargement de Holocom..."
  Invoke-WebRequest -Uri $ZipUrl -OutFile $Zip
  Stop-Holocom
  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
  Expand-Archive -Path $Zip -DestinationPath $Stage -Force
  if (-not (Test-Path (Join-Path $Stage "Holocom.exe"))) { throw "L'archive Holocom est incomplète." }
  New-Item -ItemType Directory -Force -Path $Root | Out-Null
  foreach ($name in @("app", "runtime")) {
    $target = Join-Path $Root $name
    if (Test-Path $target) { Remove-Item $target -Recurse -Force }
  }
  Copy-Item -Path (Join-Path $Stage "*") -Destination $Root -Recurse -Force

  $Startup = Join-Path ([Environment]::GetFolderPath("Startup")) "Holocom.lnk"
  if (Test-Path $Startup) { Remove-Item $Startup -Force }
  Write-HolocomShortcuts
}

$Setup = Join-Path $env:TEMP "Holocom-Setup.exe"
try {
  Write-Host "Téléchargement de l'installeur Holocom..."
  Invoke-WebRequest -Uri $SetupUrl -OutFile $Setup
  Stop-Holocom
  $Install = Start-Process -FilePath $Setup -ArgumentList "/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES" -Wait -PassThru
  if ($Install.ExitCode -ne 0) { throw "L'installeur Holocom a échoué." }
} catch {
  Install-FromZip
}

Write-Host ""
Write-Host "Holocom est installé."
Write-Host "Utilise le raccourci Jouer à SWTOR : le jeu et Holocom démarrent ensemble."
Write-Host "Holocom se met à jour tout seul au lancement."
Write-Host "Il se ferme quand le jeu se ferme, et il ne démarre pas avec Windows."
$AppExe = Join-Path $Root "Holocom.exe"
if (-not (Test-Path $AppExe)) { throw "Holocom.exe est introuvable après l'installation." }
Write-HolocomShortcuts
Start-Process $AppExe
