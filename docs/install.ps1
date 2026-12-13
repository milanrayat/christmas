# BrickWinter installer for Windows: snow on your desktop.
#
#   irm https://milanrayat.github.io/christmas/install.ps1 | iex
#
# Downloads the latest release for this PC (x64 or Arm), puts it in
# %LOCALAPPDATA%\Programs\BrickWinter (no admin rights needed), adds it to the
# Start menu and opens it. Nothing else is changed. To uninstall:
#
#   irm https://milanrayat.github.io/christmas/uninstall.ps1 | iex
#
# Keep this file plain ASCII: PowerShell may read it without a text encoding.

& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'   # the progress bar makes downloads very slow
  # older Windows 10 PowerShell defaults to TLS 1.0, which GitHub refuses
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072

  $repo = 'milanrayat/christmas'
  $app = 'BrickWinter'
  $dest = Join-Path $env:LOCALAPPDATA "Programs\$app"

  function Fail($msg) {
    Write-Host ''
    Write-Host $msg -ForegroundColor Red
    Write-Host ''
  }

  if ([Environment]::OSVersion.Version.Major -lt 10) { Fail 'BrickWinter needs Windows 10 or 11.'; return }

  $arch = 'x64'
  try {
    # 12 = Arm64 (reliable even when PowerShell itself runs emulated)
    if ((Get-CimInstance Win32_Processor | Select-Object -First 1).Architecture -eq 12) { $arch = 'arm64' }
  } catch {
    if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { $arch = 'arm64' }
  }

  Write-Host ''
  Write-Host "*  Installing $app " -NoNewline -ForegroundColor White
  Write-Host "(Windows, $arch)" -ForegroundColor DarkGray
  Write-Host ''

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("brickwinter-" + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $zip = Join-Path $tmp "$app.zip"
    $url = "https://github.com/$repo/releases/latest/download/$app-Windows-$arch.zip"
    if ($env:BRICKWINTER_TEST_ZIP) {
      # automated tests install a freshly built zip instead of the release
      Copy-Item -LiteralPath $env:BRICKWINTER_TEST_ZIP -Destination $zip
    } else {
      Write-Host 'Downloading (about 100 MB)...'
      try { Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing }
      catch { Fail 'Download failed. Check your internet connection and try again.'; return }
    }

    Write-Host 'Unpacking...'
    $out = Join-Path $tmp 'out'
    try {
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      [IO.Compression.ZipFile]::ExtractToDirectory($zip, $out)
    } catch { Fail 'The download looks damaged. Please try again.'; return }
    if (-not (Test-Path (Join-Path $out "$app.exe"))) { Fail "The download did not contain $app.exe."; return }

    $running = Get-Process -Name $app -ErrorAction SilentlyContinue
    if ($running) {
      Write-Host 'Closing the running copy...'
      $running | Stop-Process -Force
      $running | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 500
    }

    if (Test-Path $dest) {
      $removed = $false
      for ($i = 0; $i -lt 20 -and -not $removed; $i++) {
        try { Remove-Item -LiteralPath $dest -Recurse -Force; $removed = $true }
        catch { Start-Sleep -Milliseconds 300 }
      }
      if (-not $removed) { Fail "Could not replace $dest. Quit BrickWinter from its tray icon and try again."; return }
    }
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    Move-Item -LiteralPath $out -Destination $dest

    Write-Host 'Opening...'
    # BrickWinter adds itself to the Start menu when it starts
    Start-Process -FilePath (Join-Path $dest "$app.exe")

    Write-Host ''
    Write-Host 'Done! Look for the snowflake in the taskbar corner, near the clock' -ForegroundColor White
    Write-Host '(click ^ if you do not see it). BrickWinter is also in the Start menu.' -ForegroundColor White
    Write-Host "Installed to $dest" -ForegroundColor DarkGray
    Write-Host ''
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
