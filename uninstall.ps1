<#
  Removes Afterglow for the current Windows user and puts your previous screen saver back.
    ./uninstall.ps1                 keep your Afterglow settings, in case you return
    ./uninstall.ps1 -RemoveSettings also delete settings, the list of what played, and the cache
  Pictures you saved and screensavers you wrote are yours: they stay in Pictures\Afterglow and Documents\Afterglow.
#>
param([string]$Dir = "$env:LOCALAPPDATA\Programs\Afterglow", [switch]$RemoveSettings, [string]$Key = 'HKCU:\Control Panel\Desktop')
$ErrorActionPreference = 'Stop'
$real = $Key -eq 'HKCU:\Control Panel\Desktop'
$cur = (Get-ItemProperty $Key -Name 'SCRNSAVE.EXE' -ErrorAction SilentlyContinue).'SCRNSAVE.EXE'
$mine = if (Test-Path "$Dir\Afterglow.scr") { (New-Object -ComObject Scripting.FileSystemObject).GetFile("$Dir\Afterglow.scr").ShortPath } else { '' }
if ($cur -and ($cur -eq $mine -or $cur -eq "$Dir\Afterglow.scr")) {
  $old = if (Test-Path "$Dir\previous-screensaver.txt") { (Get-Content "$Dir\previous-screensaver.txt" -Encoding UTF8 | Select-Object -First 1) } else { '' }
  if ($old) { Set-ItemProperty $Key 'SCRNSAVE.EXE' $old; Write-Output "Put back your previous screen saver: $old" }
  else {
    Remove-ItemProperty $Key 'SCRNSAVE.EXE'; Write-Output 'Windows now has no screen saver set.'
    if ($real) { $api = Add-Type -PassThru -Namespace Afterglow -Name Spi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, uint b, System.IntPtr c, uint d);'; [void]$api::SystemParametersInfo(0x11, 0, [IntPtr]::Zero, 3) }
  }
}
Get-Process Afterglow, Afterglow.scr -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Dir\*" } | Stop-Process -Force
Start-Sleep -Milliseconds 400
if ($real) { foreach ($n in 'Afterglow.lnk', 'Start Afterglow now.lnk') { $lnk = Join-Path ([Environment]::GetFolderPath('Programs')) $n; if (Test-Path $lnk) { Remove-Item $lnk } } }
# Only the files Afterglow put there. Anything else in the folder stays.
foreach ($f in 'Afterglow.scr', 'Afterglow.exe', 'lib', 'web', 'LICENSE', 'install.cmd', 'install.ps1', 'uninstall.cmd', 'uninstall.ps1', 'previous-screensaver.txt') { if (Test-Path "$Dir\$f") { Remove-Item "$Dir\$f" -Recurse -Force } }
Get-ChildItem "$Dir\*" -File -Include 'Afterglow.*.old-*' -ErrorAction SilentlyContinue | Remove-Item -Force
if ((Test-Path $Dir) -and -not (Get-ChildItem $Dir -Force)) { Remove-Item $Dir }
if ($RemoveSettings -and $real) { foreach ($d in "$env:APPDATA\Afterglow", "$env:LOCALAPPDATA\Afterglow") { if (Test-Path $d) { Remove-Item $d -Recurse -Force } }; Write-Output 'Deleted settings, the list of what played, and the cache.' }
Write-Output 'Afterglow is uninstalled.'
