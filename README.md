# BrickWinter ❄

Gentle snow on your Mac or Windows desktop. It settles on top of your open windows and slides off when you
move them. You can roll snowballs, stack snowmen, and have snowball fights with other people
running it. The decorations are inspired by a winter night on the HEC Paris campus at
Jouy-en-Josas.

**Install** (for classmates): see the [install page](https://milanrayat.github.io/christmas/), or

- **Mac:** open Terminal and paste

  ```bash
  curl -fsSL https://milanrayat.github.io/christmas/install.sh | bash
  ```

- **Windows 10/11:** open PowerShell and paste

  ```powershell
  irm https://milanrayat.github.io/christmas/install.ps1 | iex
  ```

## How it works

- **Snow:** a 2D canvas and heightfield physics engine (`desktop/src/snow/`).
  - Snow lands on the exposed top edges of real windows.
  - A small native helper streams window bounds: `desktop/native/winwatch.swift` on macOS,
    `desktop/native/winwatch.cs` on Windows. It reads positions only, never titles or pixels,
    so no Screen Recording permission is needed.
- **Window level:** the overlay sits just above the desktop icons and below every app
  window. On macOS that is a window level; on Windows the helper makes the desktop own the
  overlay and keeps it directly above it. It captures the mouse only over snow, figures and
  its own UI.
- **Scenery:**
  - `scenery.ts` paints the HEC campus at dusk (the finned teaching building, courtyard
    and boardwalk) for *Winter Night*.
  - Over your own wallpaper it adds fairy lights, lanterns and a small corner vignette.
- **Online play:** Supabase Realtime, with no server of our own.
  - *Presence* shows who is in the snow, and *Broadcast* carries throws.
  - The project URL and publishable key go in `desktop/.env.local` (see `.env.example`).
  - Without them the app still runs, offline.
- **Profile:** a name, programme, colours and a hat, drawn as a small illustrated figure
  (`desktop/src/snow/figure.ts`). No photos and no accounts.
- **Distribution:**
  - No paid signing certificates. Mac releases are ad-hoc signed; Windows releases are unsigned.
  - The one-line installers (`docs/install.sh`, `docs/install.ps1`) download without the
    "from the internet" mark, so neither Gatekeeper nor SmartScreen stops them.
  - The app updates itself from GitHub Releases (`desktop/electron/updater.ts`).
  - Windows builds are made and smoke-tested on GitHub Actions
    (`.github/workflows/windows.yml`), since they need a Windows machine.

## Layout

```
shared/     @brickwinter/shared: settings + player profile schema
desktop/    Electron + Vite + React app
  electron/   main process: windows, tray menu, settings, updater
  native/     winwatch helpers (Swift for macOS, C# for Windows)
  src/snow/   physics, rendering, scenery, figures, who's-online panel
  src/welcome/  first-run profile window
  src/multiplayer/  Supabase Realtime client
docs/       GitHub Pages install page + install.sh / install.ps1 / uninstall.ps1
scripts/    release.sh
.github/    Windows build + smoke test (GitHub Actions)
```

## Develop

```bash
npm install
npm run dev
```

On macOS you need the Xcode command-line tools (`xcode-select --install`) for the Swift helper.
On Windows the C# helper is compiled with the compiler that ships with Windows; nothing extra to
install. Without a helper the app still runs, but snow won't pile on windows.

## Release

1. Bump `version` in `desktop/package.json`. Running copies only update to a higher version.
2. Push the commit, then run `scripts/release.sh` on a Mac. It builds the Mac zips and DMG,
   tags the commit, starts the Windows build on GitHub Actions, and publishes the release
   once the Windows zips are attached. Pass `--draft` to stop before publishing.
3. The Windows build reads the Supabase URL and publishable key from the `SUPABASE_URL` and
   `SUPABASE_KEY` repository variables.
