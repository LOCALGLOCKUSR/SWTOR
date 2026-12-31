# Installs a downloaded Holocom package over an existing install.
# Holocom copies this file to the temp folder before running it, so the install folder stays free.
# The current version is only moved aside: any failure puts it back.
param(
  [Parameter(Mandatory = $true)][string]$Root,
  [Parameter(Mandatory = $true)][string]$Zip,
  [switch]$Play,
  [switch]$NoRelaunch
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Root = $Root.TrimEnd('\', '/')
$Stage = "$Root.update"
$Backup = "$Root.previous"
$Lock = Join-Path $Root 'updating.lock'
$Log = Join-Path $Root 'holocom.log'
$Splash = $null
$script:Restored = $true # False when a rollback could not put every file back.

function Write-Log([string]$Message) {
  try { Add-Content -LiteralPath $Log -Encoding UTF8 -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $Message) } catch { }
}

function Show-Splash {
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $form = New-Object System.Windows.Forms.Form
    $form.Text = 'Holocom update'
    $form.FormBorderStyle = 'FixedDialog'
    $form.ControlBox = $false
    $form.StartPosition = 'CenterScreen'
    $form.ClientSize = New-Object System.Drawing.Size(380, 96)
    $form.BackColor = [System.Drawing.Color]::FromArgb(10, 27, 44)
    $label = New-Object System.Windows.Forms.Label
    $label.Dock = 'Fill'
    $label.TextAlign = 'MiddleCenter'
    $label.ForeColor = [System.Drawing.Color]::FromArgb(234, 250, 255)
    $label.Font = New-Object System.Drawing.Font('Segoe UI', 11)
    $label.Text = "Holocom is installing its update.`r`nIt will reopen by itself."
    $form.Controls.Add($label)
    $form.Show()
    [System.Windows.Forms.Application]::DoEvents()
    return $form
  } catch {
    return $null
  }
}

function Stop-Holocom {
  $prefix = $Root + [IO.Path]::DirectorySeparatorChar
  for ($try = 0; $try -lt 20; $try++) {
    $running = @(Get-Process -Name Holocom, node -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) })
    if (-not $running.Count) { return }
    # The first second is left to Holocom so it can close normally.
    if ($try -ge 2) { $running | Stop-Process -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 500
  }
  throw 'Holocom is still running.'
}

function Remove-Folder([string]$Path) {
  if (Test-Path -LiteralPath $Path) { Remove-Item -LiteralPath $Path -Recurse -Force }
}

# Moves every packaged item into place. Personal files (config.json, overlay.html, webview...) are not in the package.
function Install-Stage {
  $done = New-Object System.Collections.ArrayList
  try {
    Remove-Folder $Backup
    New-Item -ItemType Directory -Path $Backup | Out-Null
    foreach ($item in Get-ChildItem -LiteralPath $Stage -Force) {
      $target = Join-Path $Root $item.Name
      $saved = Join-Path $Backup $item.Name
      $entry = @{ Target = $target; Saved = $saved; HadOld = $false; HasNew = $false }
      [void]$done.Add($entry)
      if (Test-Path -LiteralPath $target) {
        Move-Item -LiteralPath $target -Destination $saved
        $entry.HadOld = $true
      }
      Move-Item -LiteralPath $item.FullName -Destination $target
      $entry.HasNew = $true
    }
  } catch {
    $reason = $_.Exception.Message
    $script:Restored = $false
    for ($i = $done.Count - 1; $i -ge 0; $i--) {
      $entry = $done[$i]
      if ($entry.HasNew) { Move-Item -LiteralPath $entry.Target -Destination (Join-Path $Stage (Split-Path $entry.Target -Leaf)) }
      if ($entry.HadOld) { Move-Item -LiteralPath $entry.Saved -Destination $entry.Target }
    }
    $script:Restored = $true
    throw $reason
  }
}

$failed = $false
try {
  Set-Content -LiteralPath $Lock -Value $PID
  if (-not $NoRelaunch) { $Splash = Show-Splash }

  # Everything slow happens before the installed version is touched.
  Remove-Folder $Stage
  Expand-Archive -LiteralPath $Zip -DestinationPath $Stage -Force
  # The checksum already covers the content. Only what every future package contains is required here.
  foreach ($name in @('Holocom.exe', 'version.txt')) {
    if (-not (Test-Path -LiteralPath (Join-Path $Stage $name))) { throw "The update is incomplete: $name is missing." }
  }

  for ($attempt = 1; ; $attempt++) {
    try {
      Stop-Holocom
      Install-Stage
      break
    } catch {
      if ($attempt -ge 5 -or -not $script:Restored) { throw }
      Start-Sleep -Seconds 1
    }
  }
  Write-Log ('Updated to ' + (Get-Content -LiteralPath (Join-Path $Root 'version.txt') -Raw).Trim() + '.')
} catch {
  $failed = $true
  Write-Log ('Update failed: ' + $_.Exception.Message)
} finally {
  if ($script:Restored) { try { Remove-Folder $Backup } catch { } }
  else { Write-Log "Some files of the previous version are still in $Backup. Run Holocom-Setup.exe again." }
  foreach ($path in @($Stage, $Zip, $Lock)) { try { Remove-Folder $path } catch { } }
  if ($Splash) { try { $Splash.Close() } catch { } }
}

if (-not $NoRelaunch) {
  $env:HOLOCOM_SKIP_UPDATE = '1'
  $start = @{ FilePath = (Join-Path $Root 'Holocom.exe'); WorkingDirectory = $Root }
  if ($Play) { $start.ArgumentList = '--play' }
  Start-Process @start
}
if ($failed) { exit 1 }
