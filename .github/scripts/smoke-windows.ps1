# CI smoke test for the Windows build (GitHub Actions, windows-latest).
#   1. installs the fresh zip with the real installer (docs/install.ps1) under
#      Windows PowerShell 5.1, the version classmates have
#   2. opens Notepad, restarts BrickWinter with DevTools, and checks that the
#      snow window sits above the desktop and below Notepad, that the helper
#      reports Notepad's rectangle, and that the snow animates without errors
#   3. saves screenshots and logs to $env:SMOKE_OUT
# Online play stays off so the test never shows up in the real HEC room.
param([string]$Zip)

$ErrorActionPreference = 'Stop'
$out = $env:SMOKE_OUT
New-Item -ItemType Directory -Force -Path $out | Out-Null
$failures = New-Object System.Collections.Generic.List[string]
function Check($ok, $what) {
  if ($ok) { Write-Host "PASS  $what" -ForegroundColor Green }
  else { Write-Host "FAIL  $what" -ForegroundColor Red; $failures.Add($what) }
}

Add-Type -AssemblyName System.Drawing, System.Windows.Forms
function Shot($name) {
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
  $bmp.Save((Join-Path $out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class ZOrder {
  delegate bool Proc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Proc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  public struct RECT { public int L, T, R, B; }
  // visible top-level windows, front to back: "pid|class|width|owner"
  public static List<string> List() {
    var rows = new List<string>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      var s = new StringBuilder(64); GetClassName(h, s, 64);
      RECT r; GetWindowRect(h, out r);
      var o = new StringBuilder(64); var owner = GetWindow(h, 4);
      if (owner != IntPtr.Zero) GetClassName(owner, o, 64);
      rows.Add(pid + "|" + s + "|" + (r.R - r.L) + "|" + o);
      return true;
    }, IntPtr.Zero);
    return rows;
  }
}
'@

# ---- 1. install with the real installer, as a classmate would
$settingsDir = Join-Path $env:APPDATA '@brickwinter\desktop'
New-Item -ItemType Directory -Force -Path $settingsDir | Out-Null
@{
  snowEnabled = $true; backgroundMode = 'overlay'; interactionMode = 'smart'; decorations = $true
  multiplayerEnabled = $false; room = 'TST0'; settingsVersion = 2
  profile = @{ name = 'CI Test'; programme = 'MBA'; skinHex = '#c68e6b'; hairHex = '#3b2a20'
    coatHex = '#b3263a'; scarfHex = '#e8c46a'; hat = 'bobble' }
} | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 (Join-Path $settingsDir 'settings.json')

$env:BRICKWINTER_TEST_ZIP = (Resolve-Path $Zip).Path
& powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -Raw 'docs\install.ps1' | Invoke-Expression" | Tee-Object -FilePath (Join-Path $out 'install.log')
$installed = Join-Path $env:LOCALAPPDATA 'Programs\BrickWinter\BrickWinter.exe'
Check (Test-Path $installed) 'installer put BrickWinter.exe in %LOCALAPPDATA%\Programs\BrickWinter'
Start-Sleep -Seconds 12
Check ([bool](Get-Process BrickWinter -ErrorAction SilentlyContinue)) 'installer started BrickWinter'
Check (Test-Path (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\BrickWinter.lnk')) 'BrickWinter added itself to the Start menu'
Shot '1-after-install'

# ---- 2. restart with DevTools and logging, with Notepad open in front
Get-Process BrickWinter -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
$env:ELECTRON_ENABLE_LOGGING = '1'
$app = Start-Process -FilePath $installed -ArgumentList '--remote-debugging-port=9222' -PassThru `
  -RedirectStandardOutput (Join-Path $out 'app-stdout.log') -RedirectStandardError (Join-Path $out 'app-stderr.log')
Start-Sleep -Seconds 10
$notepad = Start-Process notepad -PassThru
Start-Sleep -Seconds 4
Shot '2-notepad-and-snow'

$probe = node .github/scripts/probe.mjs 9222 | Out-String
$probe | Set-Content (Join-Path $out 'probe.json')
Write-Host $probe
$p = $probe | ConvertFrom-Json
Check ($p.canvas -eq $true) 'overlay page rendered its canvas'
Check ($p.fps -ge 20) "snow animates ($($p.fps) frames/s)"
Check ($p.errors.Count -eq 0) "no page errors ($($p.errors -join ' / '))"
Check ($p.profile -eq 'CI Test' -and $p.online -eq $false) 'settings loaded (profile set, online off)'
Check ($p.windows.Count -ge 1) "helper reports app windows ($($p.windows.Count))"
Select-String -Path (Join-Path $out 'app-stdout.log'), (Join-Path $out 'app-stderr.log') -Pattern 'winwatch layer: ok' -Quiet |
  ForEach-Object { Check $_ 'helper reports the snow window is layered on the desktop' }

$order = [ZOrder]::List()
$order | Set-Content (Join-Path $out 'zorder.txt')
$snowIdx = -1; $notepadIdx = -1; $desktopIdx = -1
for ($i = 0; $i -lt $order.Count; $i++) {
  $f = $order[$i].Split('|')
  if ([int]$f[0] -eq $app.Id -and $f[1] -like 'Chrome_WidgetWin*' -and [int]$f[2] -gt 600 -and $snowIdx -lt 0) { $snowIdx = $i }
  if ([int]$f[0] -eq $notepad.Id -and $notepadIdx -lt 0) { $notepadIdx = $i }
  if ($f[1] -eq 'Progman') { $desktopIdx = $i }
}
Write-Host "z-order: notepad=$notepadIdx snow=$snowIdx desktop=$desktopIdx"
Check ($snowIdx -ge 0) 'snow window found'
Check ($notepadIdx -ge 0 -and $notepadIdx -lt $snowIdx) 'snow window is below Notepad'
Check ($desktopIdx -lt 0 -or $snowIdx -lt $desktopIdx) 'snow window is above the desktop'
$snowRow = if ($snowIdx -ge 0) { $order[$snowIdx] } else { '' }
Check ($snowRow -match '\|(Progman|WorkerW)$') "snow window is owned by the desktop ($snowRow)"

# the snow must stay below an app that is clicked to the front
# let some snow settle on Notepad for the screenshot
Start-Sleep -Seconds 25
Shot '2b-snow-on-notepad'
(New-Object -ComObject WScript.Shell).AppActivate($notepad.Id) | Out-Null
Start-Sleep -Seconds 2
$order2 = [ZOrder]::List()
$s2 = -1; $n2 = -1
for ($i = 0; $i -lt $order2.Count; $i++) {
  $f = $order2[$i].Split('|')
  if ([int]$f[0] -eq $app.Id -and $f[1] -like 'Chrome_WidgetWin*' -and [int]$f[2] -gt 600 -and $s2 -lt 0) { $s2 = $i }
  if ([int]$f[0] -eq $notepad.Id -and $n2 -lt 0) { $n2 = $i }
}
Check ($n2 -ge 0 -and $n2 -lt $s2) 'snow stays below Notepad after activating it'

# Notepad closed: the snow on it should fall; just make sure nothing crashes
Stop-Process -Id $notepad.Id -Force
Start-Sleep -Seconds 4
Shot '3-after-closing-notepad'
Check (-not $app.HasExited) 'BrickWinter still running at the end'

Get-Process BrickWinter -ErrorAction SilentlyContinue | Stop-Process -Force
Select-String -Path (Join-Path $out 'app-stdout.log'), (Join-Path $out 'app-stderr.log') -Pattern 'winwatch' -ErrorAction SilentlyContinue |
  ForEach-Object { Write-Host $_.Line }

if ($failures.Count -gt 0) {
  Write-Host "`n$($failures.Count) check(s) failed" -ForegroundColor Red
  exit 1
}
Write-Host "`nAll checks passed" -ForegroundColor Green
