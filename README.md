# BrickWinter ❄

Gentle snow on your Mac desktop. It settles on top of your open windows and slides off when you
move them. You can roll snowballs, stack snowmen, and have snowball fights with other people
running it. The decorations are inspired by a winter night on the HEC Paris campus at
Jouy-en-Josas.

**Install** (for classmates): open Terminal and paste

```bash
curl -fsSL https://milanrayat.github.io/christmas/install.sh | bash
```

or see the [install page](https://milanrayat.github.io/christmas/).

## How it works

- **Snow:** a 2D canvas and heightfield physics engine (`desktop/src/snow/`).
  - Snow lands on the exposed top edges of real windows.
  - A small Swift helper (`desktop/native/winwatch.swift`) streams window bounds. It reads
    positions only, so no Screen Recording permission is needed.
- **Window level:** the overlay sits just above Finder's desktop icons and below every app
  window. It captures the mouse only over snow, figures and its own UI.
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
  - Releases are ad-hoc signed, since there's no paid Apple Developer ID.
  - The curl installer avoids Gatekeeper's quarantine.
  - The app updates itself from GitHub Releases (`desktop/electron/updater.ts`).

## Layout

```
shared/     @brickwinter/shared: settings + player profile schema
desktop/    Electron + Vite + React app
  electron/   main process: windows, tray menu, settings, updater
  native/     winwatch.swift window-bounds helper
  src/snow/   physics, rendering, scenery, figures, who's-online panel
  src/welcome/  first-run profile window
  src/multiplayer/  Supabase Realtime client
docs/       GitHub Pages install page + install.sh
scripts/    release.sh
```

## Develop

```bash
npm install
npm run dev
```

You need macOS with the Xcode command-line tools (`xcode-select --install`) for the Swift helper.

## Release

1. Bump `version` in `desktop/package.json`. Running copies only update to a higher version.
2. Run `scripts/release.sh` to build the arm64 and x64 zips plus a universal DMG and publish
   them as a GitHub release. Pass `--draft` to test first.
