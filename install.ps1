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

function Install-FromZip {
  $Zip = Join-Path $env:TEMP "Holocom-Windows.zip"
  Write-Host "Telechargement de Holocom..."
  Invoke-WebRequest -Uri $ZipUrl -OutFile $Zip
  Stop-Holocom
  New-Item -ItemType Directory -Force -Path $Root | Out-Null
  Expand-Archive -Path $Zip -DestinationPath $Root -Force

  $Startup = Join-Path ([Environment]::GetFolderPath("Startup")) "Holocom.lnk"
  if (Test-Path $Startup) { Remove-Item $Startup -Force }

  $Desktop = [Environment]::GetFolderPath("Desktop")
  $Shell = New-Object -ComObject WScript.Shell

  $Icon = Join-Path $Root "Holocom.exe"

  $Play = $Shell.CreateShortcut((Join-Path $Desktop "Jouer a SWTOR.lnk"))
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

$Setup = Join-Path $env:TEMP "Holocom-Setup.exe"
try {
  Write-Host "Telechargement de l'installeur Holocom..."
  Invoke-WebRequest -Uri $SetupUrl -OutFile $Setup
  Stop-Holocom
  $Install = Start-Process -FilePath $Setup -ArgumentList "/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES" -Wait -PassThru
  if ($Install.ExitCode -ne 0) { throw "L'installeur Holocom a echoue." }
} catch {
  Install-FromZip
}

Write-Host ""
Write-Host "Holocom est installe."
Write-Host "Utilise le raccourci Jouer a SWTOR : le jeu et Holocom demarrent ensemble."
Write-Host "Holocom se met a jour tout seul au lancement."
Write-Host "Il se ferme quand le jeu se ferme, et il ne demarre pas avec Windows."
$AppExe = Join-Path $Root "Holocom.exe"
if (-not (Test-Path $AppExe)) { throw "Holocom.exe est introuvable apres l'installation." }
Start-Process $AppExe
