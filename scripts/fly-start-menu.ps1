# Puts the game in the Windows Start menu (run this in your own PowerShell, so the shortcuts are really yours): 2185, 2185 (online maps), and 2185 - launch from my station.
param([string]$Target = 'C:\Games\2185')
$ErrorActionPreference = 'Stop'
$dir = Join-Path ([Environment]::GetFolderPath('Programs')) '2185'
New-Item -ItemType Directory -Force $dir | Out-Null
$shell = New-Object -ComObject WScript.Shell
foreach ($s in @(@('2185', ''), @('2185 - launch from my station', ' -Station'), @('2185 (online maps)', ' -Online'))) {
	$link = $shell.CreateShortcut((Join-Path $dir "$($s[0]).lnk"))
	$link.TargetPath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
	$link.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Target\play.ps1`"$($s[1])"
	$link.WorkingDirectory = $Target
	$link.IconLocation = "$Target\public\favicon.ico"
	$link.Save()
}
Write-Output "Start menu folder: $dir"
