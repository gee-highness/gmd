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
