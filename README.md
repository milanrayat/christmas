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
cp .env.example server/.env  # optional: GEMINI_API_KEY or OPENAI_API_KEY (mock fallback otherwise)
```

Optional renderer env (e.g. `desktop/.env`): `VITE_AVATAR_API_URL`, `VITE_MULTIPLAYER_URL`
(both default to `http://localhost:8787`).

## Packaging (macOS dmg, arm64 + x64)

```bash
npm run dist             # electron-builder → desktop/release/*.dmg
```

## What's implemented (MVP, Phases 1 + 2)

- **Menu Bar control** — Tray-only app (`app.dock.hide()`): snow on/off, background mode
  (transparent overlay vs. full brick winter sky), interaction mode (smart vs. passive
  click-through), avatar editor, room picker, launch-at-login, quit.
- **Desktop-layer overlay** — `type: 'desktop'` frameless transparent window sized to
  `workArea` on every display change, `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false })`.
- **Brick holiday scene (R3F)** — glossy ABS-plastic materials with clearcoat, brick-stud
  rims, `THREE.InstancedMesh` snowfall (~420 tumbling cubes), brick Christmas trees with
  star toppers, wrapped presents, glowing string lights, walking/idling minifigure players.
- **Battery guard** — demand-driven render loop: 30 FPS idle cap, uncapped while
  dragging/throwing, full pause on macOS lock screen/suspend via `powerMonitor`.
- **Snow interactions** — click the snowbank to pack a snowball; drag one onto another to
  stack (base → torso → head); the third tier snaps a carrot nose, coal studs, scarf and
  top hat into a brick snowman with a pop-in animation. Drag fast and release to slingshot
  a throw with an arcing trajectory and brick-burst snow splats on player hits.
- **Avatar creator** — upload a photo or capture from the FaceTime camera, POST to
  `/api/extract-avatar` (vision LLM with strict JSON schema, deterministic mock fallback),
  preview the live rotating 3D minifigure, tweak every trait, save locally. Faces are drawn
  programmatically onto an offscreen canvas and applied as a `THREE.CanvasTexture` on the
  cylindrical head; hairpieces and holiday hats snap onto the head stud. The photo is held
  in memory only and discarded immediately after extraction — never written to disk or
  broadcast.
- **Smart click-through** — `setIgnoreMouseEvents(true, { forward: true })` driven by R3F
  raycast hover: snow/snowballs/players/snowmen capture clicks, empty sky passes through.
- **Multiplayer-ready** — `desktop/src/multiplayer/useMultiplayer.ts` speaks the exact
  message protocol `/server` implements (join/peers/pos/throw/snowman, 25-player room cap);
  with no server reachable it degrades to a fully working local session.

## Roadmap

- [x] Step 1 — monorepo, AvatarTraits schema, Electron desktop-layer window + Tray
- [x] MVP (Phases 1 + 2) — brick snow scene, avatar creator modal, snowmen, smart click-through
- [x] Step 2 — `/server`: Socket.io rooms + stateless `/api/extract-avatar` (Gemini/OpenAI/mock)
- [ ] Polish — shared snowmen persistence, room-scoped snowball aiming UI, packaging icons
