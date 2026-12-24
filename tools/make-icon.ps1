# Draws host/afterglow.ico (a setting sun with a reflection) at every size Windows wants.
Add-Type -AssemblyName System.Drawing
$out = Join-Path (Split-Path $PSScriptRoot) 'host\afterglow.ico'; $sizes = 16, 20, 24, 32, 40, 48, 64, 128, 256; $png = @()
foreach ($n in $sizes) {
  $b = New-Object Drawing.Bitmap $n, $n; $g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'; $k = $n / 64.0
  $p = New-Object Drawing.Drawing2D.GraphicsPath; $r = 28 * $k; $p.AddArc(0, 0, $r, $r, 180, 90); $p.AddArc($n - $r, 0, $r, $r, 270, 90); $p.AddArc($n - $r, $n - $r, $r, $r, 0, 90); $p.AddArc(0, $n - $r, $r, $r, 90, 90); $p.CloseFigure()
  $g.FillPath((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(27, 34, 48))), $p)
  foreach ($c in @(24, 255, 106, 61), @(16, 255, 180, 92), @(8, 255, 240, 207)) { $g.FillPie((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb($c[1], $c[2], $c[3]))), [single]((32 - $c[0]) * $k), [single]((40 - $c[0]) * $k), [single](2 * $c[0] * $k), [single](2 * $c[0] * $k), 180, 180) }
  $pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(200, 255, 106, 61)), ([single](3.6 * $k)); $pen.StartCap = $pen.EndCap = 'Round'; $g.DrawLine($pen, [single](12 * $k), [single](46.5 * $k), [single](52 * $k), [single](46.5 * $k)); if ($n -ge 24) { $g.DrawLine($pen, [single](19 * $k), [single](53 * $k), [single](45 * $k), [single](53 * $k)) }
  $m = New-Object IO.MemoryStream; $b.Save($m, 'Png'); $png += , $m.ToArray(); $g.Dispose(); $b.Dispose()
}
$s = New-Object IO.MemoryStream; $w = New-Object IO.BinaryWriter $s; $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count); $at = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) { $d = $sizes[$i] % 256; $w.Write([byte]$d); $w.Write([byte]$d); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$png[$i].Length); $w.Write([uint32]$at); $at += $png[$i].Length }
$png | ForEach-Object { $w.Write([byte[]]$_) }; [IO.File]::WriteAllBytes($out, $s.ToArray()); Write-Output "$out $($s.Length) bytes"
