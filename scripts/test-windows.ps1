# Installs, starts, updates and removes Holocom for real. Only for a throwaway Windows, such as GitHub Actions.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (-not $env:CI) { throw 'This script removes the installed Holocom. It only runs in CI.' }

$release = Resolve-Path "$PSScriptRoot/../release"
$setup = Join-Path $release 'Holocom-Setup.exe'
$version = (Get-Content "$PSScriptRoot/../package.json" -Raw | ConvertFrom-Json).version
$folder = Join-Path $env:LOCALAPPDATA 'Holocom'
$exe = Join-Path $folder 'holocom.exe'
$desktop = [Environment]::GetFolderPath('Desktop')
$oldKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3C2A71-6B14-4E90-9C2D-1A7B5E4D8F20}_is1'
$newKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Holocom'

function Assert($Condition, [string]$Message) { if (-not $Condition) { throw "FAILED: $Message" }; Write-Host "ok  $Message" }

function Wait-Version([string]$Expected, [int]$Seconds = 60) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  while ($clock.Elapsed.TotalSeconds -lt $Seconds) {
    try {
      $state = Invoke-RestMethod http://127.0.0.1:43187/api/state -TimeoutSec 2
      if ($state.version -eq $Expected) { return [math]::Round($clock.Elapsed.TotalSeconds, 1) }
    } catch { }
    Start-Sleep -Milliseconds 100
  }
  if (Test-Path "$folder/holocom.log") { Get-Content "$folder/holocom.log" -Tail 20 | Write-Host }
  throw "FAILED: Holocom $Expected did not answer."
}

function Stop-Holocom {
  & taskkill.exe /IM Holocom.exe /T /F 2>&1 | Out-Null
  $global:LASTEXITCODE = 0
  Start-Sleep -Seconds 1
}

function Remove-Holocom {
  Stop-Holocom
  Start-Process "$folder/uninstall.exe" -ArgumentList '/S' -Wait
  Start-Sleep -Seconds 3
}

Write-Host '--- new installation'
$clock = [Diagnostics.Stopwatch]::StartNew()
Start-Process $setup -ArgumentList '/S' -Wait
Write-Host "    installed in $([math]::Round($clock.Elapsed.TotalSeconds, 1)) s, $([math]::Round((Get-ChildItem $folder -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 1)) MB on disk"
Assert (Test-Path $newKey) 'listed in Windows settings'
Assert (Test-Path "$desktop/Holocom.lnk") 'Holocom shortcut'
Assert (Test-Path "$desktop/Play SWTOR.lnk") 'Play SWTOR shortcut'
foreach ($try in 'first', 'second') {
  $app = Start-Process $exe -PassThru
  Write-Host "    $try start answered in $(Wait-Version $version) s"
  Start-Sleep -Seconds 6
  $app.Refresh()
  Assert (-not $app.HasExited) 'still running'
  Assert ($app.MainWindowTitle -eq 'Holocom') 'window open'
  if ($try -eq 'first') { Stop-Holocom }
}
$second = Start-Process $exe -PassThru
Assert ($second.WaitForExit(15000)) 'a second Holocom gives way to the first'
$overlay = Invoke-WebRequest http://127.0.0.1:43187/overlay -UseBasicParsing
Assert ($overlay.Content -match 'Holocom overlay') 'included overlay served'
Assert (-not (Select-String -Path "$folder/holocom.log" -Pattern 'Crash|could not start' -Quiet)) 'no crash in the journal'

Write-Host '--- launcher password'
# A folder like the one of the game, with the stand-in launcher.
$game = Join-Path $env:RUNNER_TEMP 'Star Wars - The Old Republic'
New-Item -ItemType Directory -Force "$game/swtor/retailclient" | Out-Null
Set-Content "$game/swtor/retailclient/swtor.exe" ''
Copy-Item $env:HOLOCOM_FAKE_LAUNCHER "$game/launcher.exe"
$swtor = "$game\swtor\retailclient\swtor.exe"
$none = Start-Process $exe -ArgumentList '--fill-password', "`"$swtor`"" -Wait -PassThru
Assert ($none.ExitCode -eq 10) 'nothing happens without a saved password'
$clear = [Text.Encoding]::UTF8.GetBytes('Test!Password_42')
$purpose = [Text.Encoding]::UTF8.GetBytes('Holocom SWTOR launcher')
[IO.File]::WriteAllBytes("$folder/login.dat", [Security.Cryptography.ProtectedData]::Protect($clear, $purpose, 'CurrentUser'))
# Not -Wait: it would also wait for the launcher, which stays open.
$fill = Start-Process $exe -ArgumentList '--fill-password', '--open-launcher', "`"$swtor`"" -PassThru
$null = $fill.Handle # Keeps the exit code readable.
if (-not $fill.WaitForExit(60000)) { throw 'FAILED: the password helper did not finish.' }
Start-Sleep -Seconds 1
Get-Process launcher -ErrorAction SilentlyContinue | Stop-Process -Force
Assert ($fill.ExitCode -eq 0) "password typed (exit code $($fill.ExitCode))"
Assert ((Get-Content "$game/report.txt" -Raw).Replace("`r", '') -eq "name=`npassword=Test!Password_42`nenter=0`n") 'only the password field was filled'
Assert (-not (Select-String -Path "$folder/holocom.log" -Pattern 'Test!Password' -Quiet)) 'password not in the journal'

Write-Host '--- same version installed again over a running Holocom'
Start-Process $setup -ArgumentList '/S', '/UPDATE' -Wait
Start-Sleep -Seconds 2
Assert (-not (Get-Process holocom -ErrorAction SilentlyContinue)) 'an update does not reopen Holocom'
Remove-Holocom
Assert (-not (Test-Path $exe)) 'program removed'
Assert (-not (Test-Path "$folder/login.dat")) 'saved password removed'
Assert (-not (Test-Path $newKey)) 'no longer listed in Windows settings'
Assert (-not (Test-Path "$desktop/Play SWTOR.lnk")) 'shortcuts removed'
if (Test-Path $folder) { Remove-Item $folder -Recurse -Force }

foreach ($way in 'automatic update', 'new installer') {
  Write-Host "--- from Holocom 0.8.0 with the $way"
  $old = Join-Path $env:RUNNER_TEMP 'Holocom-0.8.0.exe'
  if (-not (Test-Path $old)) { Invoke-WebRequest https://github.com/LOCALGLOCKUSR/SWTOR/releases/download/v0.8.0/Holocom-Setup.exe -OutFile $old }
  Start-Process $old -ArgumentList '/VERYSILENT', '/NORESTART', '/SUPPRESSMSGBOXES' -Wait
  Assert (Test-Path "$folder/runtime/node.exe") 'Holocom 0.8.0 is installed'
  Set-Content "$folder/config.json" '{"gamePath":"D:\\Games\\swtor.exe","closeWithGame":false}'
  Set-Content "$folder/overlay.html" 'my overlay'

  if ($way -eq 'automatic update') {
    # The same steps as the update script inside Holocom 0.8.0.
    $stage = Join-Path $env:TEMP 'Holocom-update'
    if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
    Expand-Archive -Path (Join-Path $release 'Holocom-Windows.zip') -DestinationPath $stage -Force
    foreach ($name in 'app', 'runtime') { Remove-Item (Join-Path $folder $name) -Recurse -Force }
    Copy-Item -Path (Join-Path $stage '*') -Destination $folder -Recurse -Force
    # The player opens Holocom again from the shortcut.
    Start-Process (Join-Path $folder 'Holocom.exe') -WorkingDirectory $folder
  } else {
    # Holocom 0.8.0 is open while the new installer runs.
    $env:HOLOCOM_SKIP_UPDATE = '1'
    Start-Process (Join-Path $folder 'Holocom.exe') -WorkingDirectory $folder
    Write-Host "    0.8.0 answered in $(Wait-Version '0.8.0' 90) s"
    Remove-Item Env:HOLOCOM_SKIP_UPDATE
    Start-Process $setup -ArgumentList '/S' -Wait
    Start-Process $exe
  }

  Wait-Version $version 90 | Out-Null
  for ($i = 0; $i -lt 60 -and (Test-Path $oldKey); $i++) { Start-Sleep -Seconds 1 }
  Wait-Version $version 60 | Out-Null
  Start-Sleep -Seconds 3
  Assert (Test-Path $newKey) 'new version listed in Windows settings'
  Assert (-not (Test-Path $oldKey)) 'old version no longer listed'
  Assert (-not (Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$folder*" })) 'old service stopped'
  $left = Get-ChildItem $folder -Name | Sort-Object
  Write-Host "    folder: $($left -join ', ')"
  Assert (-not ($left | Where-Object { $_ -notin 'holocom.exe', 'uninstall.exe', 'config.json', 'overlay.html', 'holocom.log', 'fights.json', 'game-icons-v2' })) 'nothing left of 0.8'
  Assert ((Invoke-WebRequest http://127.0.0.1:43187/overlay -UseBasicParsing).Content.Trim() -eq 'my overlay') 'personal overlay kept'
  Assert ((Get-Content "$folder/config.json" -Raw) -match '"closeWithGame":\s*false') 'settings kept'
  Remove-Holocom
  Assert (Test-Path "$folder/overlay.html") 'personal files stay after removal'
  Remove-Item $folder -Recurse -Force
}
Write-Host 'All Windows tests passed.'
exit 0
