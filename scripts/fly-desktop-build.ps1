# Build the game for the desktop copy. Uses no internet data.
Set-Location (Split-Path $PSScriptRoot -Parent)
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:FLY_DIST = '.next-desktop'
$env:NEXT_FONT_GOOGLE_MOCKED_RESPONSES = Join-Path $PSScriptRoot 'offline-fonts.cjs'
node node_modules/next/dist/bin/next build
exit $LASTEXITCODE
