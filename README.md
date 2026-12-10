# BrickWinter 🧱❄️

A lightweight, macOS-only interactive desktop wallpaper: a glossy ABS-plastic brick
(Lego-inspired) holiday scene pinned behind your windows, with photo-matched minifigure
avatars and real-time multiplayer snowball fights.

## Monorepo layout

```
christmas/
├── shared/          # @brickwinter/shared — AvatarTraits schema + settings contracts
├── desktop/         # Electron + Vite + React + Three.js (R3F) desktop-layer app
│   ├── electron/    # main process: BrowserWindow, Tray, settings, smart click-through
│   ├── assets/      # tray template icon
│   └── src/         # renderer: 3D scene, avatar creator, multiplayer hooks
└── server/          # Node.js + Socket.io rooms + stateless /api/extract-avatar
```

## Core contracts

- **`AvatarTraits`** (`shared/src/index.ts`) — the single identity object produced by
  the vision LLM, edited in the creator modal, stored locally, and broadcast to rooms:
  `{ displayName, skinToneHex, skinMode, hairStyle, hairColorHex, facialHair,
  facialHairColorHex, glasses, glassesColorHex, eyebrowStyle, mouthStyle, freckles,
  jacketColorHex, holidayHat }`.
- **`OverlaySettings`** — persisted in Electron `userData/settings.json`, edited from the
  menu bar Tray, broadcast to every renderer window.
- The uploaded photo is processed in memory only: never written to disk, never sent to
  other players, and dropped immediately after trait extraction.

## macOS desktop-layer behavior

- `app.dock.hide()` — never in Dock or Cmd+Tab.
- `BrowserWindow({ type: 'desktop', transparent: true, frame: false })` sized to
  `screen.getPrimaryDisplay().workArea` — below all normal windows, under the Menu Bar,
  above the Dock.
- `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false })`.
- Smart click-through: `setIgnoreMouseEvents(true, { forward: true })` is toggled live
  from the renderer via raycast hover (`overlay:hover-capture` IPC).
- Battery guard: 30 FPS render cap when idle, auto-pause on screen lock/suspend via
  `powerMonitor`.

## Development

```bash
npm install
npm run build            # shared → dist, then desktop renderer
npm run dev              # Vite + Electron concurrently
npm run dev:server       # optional: multiplayer + /api/extract-avatar on :8787
cp .env.example .env     # optional: GEMINI_API_KEY or OPENAI_API_KEY (mock fallback otherwise)
```

## Packaging (macOS dmg, arm64 + x64)

```bash
npm run dist             # electron-builder → desktop/release/*.dmg
```

## Roadmap

- [x] Step 1 — monorepo, AvatarTraits schema, Electron desktop-layer window + Tray
- [ ] MVP (Phases 1 + 2) — brick snow scene, avatar creator modal, snowmen, smart click-through
- [ ] Step 2 — real-time multiplayer snowball fights (`/server`)
