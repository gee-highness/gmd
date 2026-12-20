# Install a self-contained copy of the game, separate from the source folder, so it can be played while the source is being worked on.
# Run again after a new build to update it; the player's save (profile folder) is kept.
param([string]$Target = 'C:\Games\2185', [switch]$NoShortcut)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path (Join-Path $root '.next-desktop\BUILD_ID'))) { throw 'No build found: run scripts\fly-desktop-build.ps1 first.' }
if (Get-NetTCPConnection -LocalPort 3185 -State Listen -ErrorAction SilentlyContinue) { throw 'The game is running: close it, then install again.' }
New-Item -ItemType Directory -Force $Target | Out-Null
foreach ($d in @('.next-desktop', 'public', 'node_modules')) {
	robocopy (Join-Path $root $d) (Join-Path $Target $d) /MIR /XD (Join-Path $root '.next-desktop\cache') /NFL /NDL /NJH /NJS /NP | Out-Null
	if ($LASTEXITCODE -ge 8) { throw "Copying $d failed (robocopy $LASTEXITCODE)." }
}
Copy-Item (Join-Path $root 'package.json'), (Join-Path $root 'next.config.ts') $Target -Force
Copy-Item (Get-Command node).Source (Join-Path $Target 'node.exe') -Force
# carry over the save from the source-folder copy the first time only
if (-not (Test-Path (Join-Path $Target 'profile')) -and (Test-Path (Join-Path $root '.fly-profile'))) {
	robocopy (Join-Path $root '.fly-profile') (Join-Path $Target 'profile') /E /XD Cache 'Code Cache' GPUCache /NFL /NDL /NJH /NJS /NP | Out-Null
}
@'
# Starts 2185: a local server and its own window. Closing the window stops the server. Offline unless -Online.
param([switch]$Online, [switch]$Station)
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:FLY_DIST = '.next-desktop'
$browser = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
	"${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge was not found.' }
$server = $null
if (-not (Get-NetTCPConnection -LocalPort 3185 -State Listen -ErrorAction SilentlyContinue)) {
	$server = Start-Process (Join-Path $PSScriptRoot 'node.exe') -ArgumentList 'node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3185' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
	for ($i = 0; $i -lt 90 -and -not (Get-NetTCPConnection -LocalPort 3185 -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
}
$flags = @("--app=http://127.0.0.1:3185/fly?allships=1$(if ($Station) { '&launch=station' })", "--user-data-dir=`"$(Join-Path $PSScriptRoot 'profile')`"", '--no-first-run', '--no-default-browser-check', '--start-maximized',
	'--disable-background-networking', '--disable-component-update', '--disable-sync', '--force_high_performance_gpu')
if (-not $Online) { $flags += '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"'; $flags += '--no-proxy-server' }
Start-Process $browser -ArgumentList $flags -Wait
if ($server) { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
'@ | Set-Content -Path (Join-Path $Target 'play.ps1') -Encoding utf8
if (-not $NoShortcut) {
	$shell = New-Object -ComObject WScript.Shell
	foreach ($s in @(@('2185', ''), @('2185 (online maps)', ' -Online'))) {
		$link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) "$($s[0]).lnk"))
		$link.TargetPath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
		$link.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Target\play.ps1`"$($s[1])"
		$link.WorkingDirectory = $Target
		$link.IconLocation = "$Target\public\favicon.ico"
		$link.Save()
	}
}
Write-Output "Installed to $Target"
