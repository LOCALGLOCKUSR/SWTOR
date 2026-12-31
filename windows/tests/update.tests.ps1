# Runs update.ps1 against a throwaway install. Usage: pwsh windows/tests/update.tests.ps1
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$script = Join-Path $PSScriptRoot '../update.ps1'
$shell = (Get-Process -Id $PID).Path
$work = Join-Path ([IO.Path]::GetTempPath()) ("holocom-test-" + [guid]::NewGuid())

function Assert($Condition, [string]$Message) { if (-not $Condition) { throw "FAILED: $Message" }; Write-Host "ok  $Message" }

function New-Tree([string]$Path, [string]$Version) {
  New-Item -ItemType Directory -Force -Path "$Path/app", "$Path/runtime" | Out-Null
  foreach ($file in 'Holocom.exe', 'version.txt', 'app/server.js', 'runtime/node.exe') { Set-Content "$Path/$file" $Version }
}

function New-Case([string]$Name) {
  $dir = Join-Path $work $Name
  New-Tree "$dir/Holocom" '1.0.0'
  Set-Content "$dir/Holocom/config.json" 'mine'
  Set-Content "$dir/Holocom/overlay.html" 'mine'
  Set-Content "$dir/Holocom/app/old.js" 'old'
  New-Tree "$dir/new" '2.0.0'
  return $dir
}

function Invoke-Update([string]$Dir) {
  Compress-Archive -Path "$Dir/new/*" -DestinationPath "$Dir/update.zip" -Force
  & $shell -NoProfile -File $script -Root "$Dir/Holocom" -Zip "$Dir/update.zip" -NoRelaunch
  return $LASTEXITCODE
}

function Get-Version([string]$Dir) {
  return (@('Holocom.exe', 'version.txt', 'app/server.js', 'runtime/node.exe') | ForEach-Object { (Get-Content "$Dir/Holocom/$_").Trim() } | Sort-Object -Unique) -join ','
}

function Assert-Clean([string]$Dir) {
  Assert (-not (Test-Path "$Dir/Holocom/updating.lock")) 'lock removed'
  Assert (-not (Test-Path "$Dir/Holocom.update")) 'staging folder removed'
  Assert (-not (Test-Path "$Dir/Holocom.previous")) 'backup removed'
  Assert ((Get-Content "$Dir/Holocom/config.json") -eq 'mine') 'settings kept'
  Assert ((Get-Content "$Dir/Holocom/overlay.html") -eq 'mine') 'overlay kept'
}

try {
  Write-Host '--- a normal update'
  $dir = New-Case 'normal'
  Assert ((Invoke-Update $dir) -eq 0) 'exit code 0'
  Assert ((Get-Version $dir) -eq '2.0.0') 'every file is the new version'
  Assert (-not (Test-Path "$dir/Holocom/app/old.js")) 'files of the old version are gone'
  Assert-Clean $dir

  Write-Host '--- an incomplete package'
  $dir = New-Case 'incomplete'
  Remove-Item "$dir/new/Holocom.exe"
  Assert ((Invoke-Update $dir) -eq 1) 'exit code 1'
  Assert ((Get-Version $dir) -eq '1.0.0') 'the old version is untouched'
  Assert (Test-Path "$dir/Holocom/app/old.js") 'old files are still there'
  Assert-Clean $dir

  Write-Host '--- a file that cannot be replaced'
  $dir = New-Case 'locked'
  $held = $null
  if ($IsLinux) { chattr +i "$dir/Holocom/version.txt" }
  else { $held = [IO.File]::Open("$dir/Holocom/version.txt", 'Open', 'Read', 'Read') }
  try { $code = Invoke-Update $dir }
  finally { if ($held) { $held.Dispose() } else { chattr -i "$dir/Holocom/version.txt" } }
  Assert ($code -eq 1) 'exit code 1'
  Assert ((Get-Version $dir) -eq '1.0.0') 'everything was rolled back'
  Assert (Test-Path "$dir/Holocom/app/old.js") 'old files are back'
  Assert-Clean $dir

  Write-Host 'All update tests passed.'
} finally {
  if (Test-Path $work) { Remove-Item $work -Recurse -Force }
}
exit 0 # The last case leaves the expected exit code 1 behind.
