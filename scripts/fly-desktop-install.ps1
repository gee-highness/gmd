# Put the game on the desktop: "2185" plays with no internet; "2185 (online maps)" also loads map tiles.
$root = Split-Path $PSScriptRoot -Parent
$desktop = [Environment]::GetFolderPath('Desktop')
$shell = New-Object -ComObject WScript.Shell
foreach ($s in @(@('2185', ''), @('2185 (online maps)', ' -Online'))) {
	$link = $shell.CreateShortcut((Join-Path $desktop "$($s[0]).lnk"))
	$link.TargetPath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
	$link.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSScriptRoot\fly-desktop.ps1`"$($s[1])"
	$link.WorkingDirectory = $root
	$link.IconLocation = "$root\public\favicon.ico"
	$link.Save()
	Write-Output "Created $($link.FullName)"
}
