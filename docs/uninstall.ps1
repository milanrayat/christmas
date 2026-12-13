# Removes BrickWinter from Windows.
#
#   irm https://milanrayat.github.io/christmas/uninstall.ps1 | iex
#
# Deletes the app, its Start menu entry, its "start with Windows" entry and
# its settings. Keep this file plain ASCII.

& {
  $app = 'BrickWinter'
  Get-Process -Name $app -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 800

  Remove-Item -LiteralPath (Join-Path $env:LOCALAPPDATA "Programs\$app") -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\$app.lnk") -Force -ErrorAction SilentlyContinue
  # settings and profile (the app stores them under its package name)
  Remove-Item -LiteralPath (Join-Path $env:APPDATA '@brickwinter') -Recurse -Force -ErrorAction SilentlyContinue

  $run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
  $key = Get-Item -LiteralPath $run -ErrorAction SilentlyContinue
  if ($key) {
    foreach ($name in $key.GetValueNames()) {
      if ([string]$key.GetValue($name) -like "*\Programs\$app\$app.exe*") {
        Remove-ItemProperty -LiteralPath $run -Name $name -ErrorAction SilentlyContinue
      }
    }
  }

  Write-Host ''
  Write-Host 'BrickWinter has been removed.' -ForegroundColor White
  Write-Host ''
}
