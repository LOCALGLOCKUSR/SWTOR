# Holocom installer for Windows.
#   irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex

$ErrorActionPreference = "Stop"
# The progress bar of Windows PowerShell makes large downloads many times slower.
$ProgressPreference = "SilentlyContinue"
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
  foreach ($name in @("Jouer a SWTOR.lnk", "Jouer à SWTOR.lnk")) {
    $previous = Join-Path $Desktop $name
    if (Test-Path $previous) { Remove-Item $previous -Force }
  }

  $Play = $Shell.CreateShortcut((Join-Path $Desktop "Play SWTOR.lnk"))
  $Play.TargetPath = $Icon
  $Play.Arguments = "--play"
  $Play.WorkingDirectory = $Root
  $Play.IconLocation = "$Icon,0"
  $Play.Description = "Start SWTOR and Holocom"
  $Play.Save()

  $App = $Shell.CreateShortcut((Join-Path $Desktop "Holocom.lnk"))
  $App.TargetPath = $Icon
  $App.WorkingDirectory = $Root
  $App.IconLocation = "$Icon,0"
  $App.Description = "Open Holocom"
  $App.Save()
}

function Install-FromZip {
  $Zip = Join-Path $env:TEMP "Holocom-Windows.zip"
  $Stage = Join-Path $env:TEMP "Holocom-install"
  Write-Host "Downloading Holocom..."
  Invoke-WebRequest -Uri $ZipUrl -OutFile $Zip
  Stop-Holocom
  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
  Expand-Archive -Path $Zip -DestinationPath $Stage -Force
  if (-not (Test-Path (Join-Path $Stage "Holocom.exe"))) { throw "The Holocom archive is incomplete." }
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
  Write-Host "Downloading the Holocom installer..."
  Invoke-WebRequest -Uri $SetupUrl -OutFile $Setup
  Stop-Holocom
  $Install = Start-Process -FilePath $Setup -ArgumentList "/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES" -Wait -PassThru
  if ($Install.ExitCode -ne 0) { throw "The Holocom installer failed." }
} catch {
  Install-FromZip
}

Write-Host ""
Write-Host "Holocom is installed."
Write-Host "Use the Play SWTOR shortcut: the game and Holocom start together."
Write-Host "Holocom updates itself at launch, or from the update banner in the app."
Write-Host "It closes when the game closes, and it does not start with Windows."
$AppExe = Join-Path $Root "Holocom.exe"
if (-not (Test-Path $AppExe)) { throw "Holocom.exe was not found after installation." }
Write-HolocomShortcuts
Start-Process $AppExe
