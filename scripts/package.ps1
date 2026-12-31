# Gathers the files of a release in release/. Run it after `npx tauri build`.
param([string]$Version = (Get-Content "$PSScriptRoot/../package.json" -Raw | ConvertFrom-Json).version)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Resolve-Path "$PSScriptRoot/.."
$target = Join-Path $root 'target/release'
$out = Join-Path $root 'release'
$stage = Join-Path $out 'stage'

$setup = Get-Item (Join-Path $target "bundle/nsis/Holocom_${Version}_x64-setup.exe")
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item $setup.FullName (Join-Path $out 'Holocom-Setup.exe')

# Holocom 0.8 updates itself with this package. Its names must not change: see src-tauri/src/handover.rs.
Copy-Item (Join-Path $target 'holocom.exe') (Join-Path $stage 'Holocom.exe')
Copy-Item $setup.FullName (Join-Path $stage 'Holocom-Setup.exe')
Set-Content (Join-Path $stage 'version.txt') $Version -NoNewline
Compress-Archive -Path "$stage/*" -DestinationPath (Join-Path $out 'Holocom-Windows.zip')
Remove-Item $stage -Recurse -Force

$sums = foreach ($name in 'Holocom-Setup.exe', 'Holocom-Windows.zip') {
  "$((Get-FileHash (Join-Path $out $name) -Algorithm SHA256).Hash.ToLower())  $name"
}
Set-Content (Join-Path $out 'SHA256SUMS.txt') $sums

$signature = "$($setup.FullName).sig"
if (Test-Path $signature) {
  @{
    version   = $Version
    pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{
      'windows-x86_64' = @{
        signature = (Get-Content $signature -Raw).Trim()
        url       = "https://github.com/LOCALGLOCKUSR/SWTOR/releases/download/v$Version/Holocom-Setup.exe"
      }
    }
  } | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $out 'latest.json')
}
Get-ChildItem $out | ForEach-Object { Write-Host ('{0,-22} {1,6:N1} MB' -f $_.Name, ($_.Length / 1MB)) }
