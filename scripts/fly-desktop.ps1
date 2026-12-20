# Start the installed game: a local server plus its own app window. Closing the window stops the server.
# Offline by default (nothing outside this laptop is reachable, so no data is used). -Online allows map tiles.
# -Watch opens a local debugging port for scripts/fly-watch.mjs.
param([switch]$Online, [switch]$Watch, [int]$Port = 3185)
$root = Split-Path $PSScriptRoot -Parent
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:FLY_DIST = '.next-desktop'
$browser = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
	"${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge was not found.' }
$server = $null
if (-not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) {
	$server = Start-Process node -ArgumentList 'node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', "$Port" -WorkingDirectory $root -WindowStyle Hidden -PassThru
	for ($i = 0; $i -lt 60 -and -not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
}
$flags = @("--app=http://127.0.0.1:$Port/fly", "--user-data-dir=`"$(Join-Path $root '.fly-profile')`"", '--no-first-run', '--no-default-browser-check', '--start-maximized',
	'--disable-background-networking', '--disable-component-update', '--disable-sync', '--force_high_performance_gpu')
if (-not $Online) { $flags += '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"'; $flags += '--no-proxy-server' }
if ($Watch) { $flags += '--remote-debugging-port=9333'; $flags += '--disable-backgrounding-occluded-windows' }  # keep drawing when covered, so measurements are true
Start-Process $browser -ArgumentList $flags -Wait
if ($server) { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
