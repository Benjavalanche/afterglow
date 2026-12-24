<#
  Builds Afterglow.scr with the C# compiler that ships inside Windows. No SDK needed.
    ./build.ps1            build into dist/
    ./build.ps1 -Fetch     first download Microsoft's WebView2 library from nuget.org into lib/
    ./build.ps1 -Zip       also make dist/Afterglow-<version>.zip
#>
param([switch]$Fetch, [switch]$Zip, [string]$Version = '1.1.0')
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot; $lib = Join-Path $root 'lib'; $dist = Join-Path $root 'dist'; $app = Join-Path $dist 'Afterglow'
$wv = '1.0.1072.54'
if ($Fetch -or -not (Test-Path "$lib\Microsoft.Web.WebView2.Core.dll")) {
  if (-not $Fetch) { throw "lib\ is empty. Run ./build.ps1 -Fetch to download Microsoft.Web.WebView2 $wv from nuget.org." }
  New-Item -ItemType Directory -Force $lib | Out-Null; $pkg = Join-Path $lib 'webview2.zip'
  [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
  Invoke-WebRequest "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/$wv" -OutFile $pkg -UseBasicParsing
  Expand-Archive $pkg "$lib\pkg" -Force
  Copy-Item "$lib\pkg\lib\net45\Microsoft.Web.WebView2.Core.dll", "$lib\pkg\runtimes\win-x64\native\WebView2Loader.dll", "$lib\pkg\LICENSE.txt" $lib -Force
  Remove-Item "$lib\pkg", $pkg -Recurse -Force
}
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw 'The .NET Framework 4 compiler was not found.' }
New-Item -ItemType Directory -Force $app | Out-Null
$refs = 'System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.Web.Extensions.dll', 'System.Xml.dll', "$lib\Microsoft.Web.WebView2.Core.dll" | ForEach-Object { "/r:$_" }
& $csc /nologo /target:winexe /platform:x64 /optimize+ /warn:3 "/win32icon:$root\host\afterglow.ico" "/win32manifest:$root\host\app.manifest" "/out:$app\Afterglow.scr" $refs "$root\host\*.cs"
if ($LASTEXITCODE) { throw 'The build failed.' }
Copy-Item "$app\Afterglow.scr" "$app\Afterglow.exe" -Force
New-Item -ItemType Directory -Force "$app\lib" | Out-Null
Copy-Item "$lib\*.dll" "$app\lib" -Force; if (Test-Path "$lib\LICENSE.txt") { Copy-Item "$lib\LICENSE.txt" "$app\lib\WebView2-LICENSE.txt" -Force }
if (Test-Path "$app\web") { Remove-Item "$app\web" -Recurse -Force }
Copy-Item "$root\web" "$app\web" -Recurse
foreach ($f in 'install.cmd', 'install.ps1', 'uninstall.cmd', 'uninstall.ps1', 'LICENSE') { if (Test-Path "$root\$f") { Copy-Item "$root\$f" $app -Force } }
if ($Zip) { $z = "$dist\Afterglow-$Version.zip"; if (Test-Path $z) { Remove-Item $z }; Compress-Archive $app $z; Write-Output "zip: $z" }
Write-Output "built: $app\Afterglow.scr"
