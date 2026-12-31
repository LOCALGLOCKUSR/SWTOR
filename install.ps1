# Installs the latest Holocom.
#   irm https://raw.githubusercontent.com/LOCALGLOCKUSR/SWTOR/main/install.ps1 | iex

$ErrorActionPreference = 'Stop'
# The progress bar of Windows PowerShell makes downloads many times slower.
$ProgressPreference = 'SilentlyContinue'
$release = 'https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download'
$setup = Join-Path $env:TEMP 'Holocom-Setup.exe'

Write-Host 'Downloading Holocom...'
Invoke-WebRequest "$release/Holocom-Setup.exe" -OutFile $setup -UseBasicParsing
$sums = Join-Path $env:TEMP 'Holocom-SHA256SUMS.txt'
Invoke-WebRequest "$release/SHA256SUMS.txt" -OutFile $sums -UseBasicParsing
$expected = (Select-String -Path $sums -Pattern '^([0-9a-f]{64})\s+Holocom-Setup\.exe').Matches[0].Groups[1].Value
if ((Get-FileHash $setup -Algorithm SHA256).Hash -ne $expected) { throw 'The download is damaged. Run the command again.' }

Write-Host 'Installing...'
$install = Start-Process $setup -ArgumentList '/S', '/R' -Wait -PassThru
Remove-Item $setup, $sums -ErrorAction SilentlyContinue
if ($install.ExitCode -ne 0) { throw 'Holocom was not installed. Close it if it is open, then try again.' }
Write-Host 'Holocom is installed and open. Use "Play SWTOR" on the desktop to start both.'
