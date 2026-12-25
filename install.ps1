<#
  Installs Afterglow for the current Windows user. No administrator rights needed.
    install.cmd                          double-click, or:
    ./install.ps1                        copy the app, add a Start menu entry, make it the screen saver
    ./install.ps1 -Minutes 5             start after five idle minutes (default: keep your setting, or 10)
    ./install.ps1 -NoActivate            copy only; choose it later in Windows or in the Afterglow window
  Your previous screen saver is remembered, and uninstall.ps1 puts it back.
#>
param([string]$Dir = "$env:LOCALAPPDATA\Programs\Afterglow", [int]$Minutes = 0, [switch]$NoActivate, [switch]$NoShortcut, [switch]$Quiet, [string]$Key = 'HKCU:\Control Panel\Desktop')
$ErrorActionPreference = 'Stop'
$from = $PSScriptRoot; if (-not (Test-Path "$from\Afterglow.scr")) { $from = Join-Path $PSScriptRoot 'dist\Afterglow' }
if (-not (Test-Path "$from\Afterglow.scr")) { throw 'Afterglow.scr was not found. Download a release, or run ./build.ps1 -Fetch first.' }

$guid = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$rt = "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$guid", "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$guid", "HKCU:\Software\Microsoft\EdgeUpdate\Clients\$guid" | Where-Object { Test-Path $_ }
if (-not $rt) { Write-Warning 'The Microsoft Edge WebView2 Runtime was not found. Windows 11 includes it; on older systems get it from https://developer.microsoft.com/microsoft-edge/webview2/' }

if ((Resolve-Path $from).Path.TrimEnd('\') -ne $Dir.TrimEnd('\')) {
  New-Item -ItemType Directory -Force $Dir | Out-Null
  # Updating while Afterglow is open: Windows will not replace a running program, but it does let us move it aside.
  Get-ChildItem $Dir -Recurse -File -Filter '*.old-*' | Remove-Item -Force -ErrorAction SilentlyContinue
  foreach ($f in @(Get-ChildItem "$Dir\*" -File -Include '*.scr', '*.exe') + @(Get-ChildItem "$Dir\lib\*.dll" -ErrorAction SilentlyContinue)) {
    try { Remove-Item $f.FullName -Force } catch { Rename-Item $f.FullName "$($f.Name).old-$(Get-Random)" }
  }
  if (Test-Path "$Dir\web\play.html") { Remove-Item "$Dir\web" -Recurse -Force }
  Copy-Item "$from\*" $Dir -Recurse -Force
}
Get-ChildItem $Dir -Recurse -File | Unblock-File
Write-Output "Copied to $Dir"
# Windows scans a new program before its first start, which can take half a minute. Do that now, not when the screen saver is due.
# '/p 0' asks for a preview in no window, so the program starts and leaves at once.
Write-Output 'Letting Windows check the new program. This can take half a minute.'
$first = New-Object Diagnostics.ProcessStartInfo "$Dir\Afterglow.scr", '/p 0'; $first.UseShellExecute = $false
try { [void][Diagnostics.Process]::Start($first).WaitForExit(60000) } catch { Write-Warning "Windows did not let Afterglow start: $($_.Exception.Message)" }

if (-not $NoShortcut) {
  $lnk = Join-Path ([Environment]::GetFolderPath('Programs')) 'Afterglow.lnk'
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk); $s.TargetPath = "$Dir\Afterglow.exe"; $s.WorkingDirectory = $Dir; $s.Description = 'Afterglow screen savers'; $s.Save()
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'Start Afterglow now.lnk')); $s.TargetPath = "$Dir\Afterglow.exe"; $s.Arguments = '/s'; $s.WorkingDirectory = $Dir; $s.Description = 'Start the screen saver right away'; $s.Save()
  Write-Output 'Added "Afterglow" and "Start Afterglow now" to the Start menu'
}

if (-not $NoActivate) {
  $scr = (New-Object -ComObject Scripting.FileSystemObject).GetFile("$Dir\Afterglow.scr").ShortPath
  $old = (Get-ItemProperty $Key -Name 'SCRNSAVE.EXE' -ErrorAction SilentlyContinue).'SCRNSAVE.EXE'
  if ($old -and $old -notmatch 'afterg') { Set-Content "$Dir\previous-screensaver.txt" $old -Encoding UTF8 }
  $sec = 0; [void][int]::TryParse([string](Get-ItemProperty $Key -Name ScreenSaveTimeOut -ErrorAction SilentlyContinue).ScreenSaveTimeOut, [ref]$sec)
  if ($Minutes -gt 0) { $sec = $Minutes * 60 } elseif ($sec -lt 60) { $sec = 600 }
  Set-ItemProperty $Key 'SCRNSAVE.EXE' $scr; Set-ItemProperty $Key ScreenSaveActive '1'; Set-ItemProperty $Key ScreenSaveTimeOut "$sec"
  if ($Key -eq 'HKCU:\Control Panel\Desktop') {
    $api = Add-Type -PassThru -Namespace Afterglow -Name Spi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, uint b, System.IntPtr c, uint d);'
    [void]$api::SystemParametersInfo(0x0F, [uint32]$sec, [IntPtr]::Zero, 3); [void]$api::SystemParametersInfo(0x11, 1, [IntPtr]::Zero, 3)
  }
  Write-Output "Afterglow is now your screen saver. It starts after $([math]::Round($sec / 60)) idle minutes."
}
if (-not $Quiet) { Write-Output 'Opening the Afterglow window, where you can browse and set everything up.'; Start-Process "$Dir\Afterglow.exe" }
