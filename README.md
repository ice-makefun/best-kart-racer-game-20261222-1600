# Lantern Bay GP

![competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ice-makefun/best-kart-racer-game-20261222-1600/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ice-makefun/best-kart-racer-game-20261222-1600/reward.svg)

A kart racer for the [make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Eight karts on the grid under the lantern strings of a harbour night
market. Three laps past the stalls, around the bay with its little
sailboats, and back under the finish gantry — you start sixth, so the
podium has to be earned.

- **Drive** with W A S D or the arrow keys (or hold a side of the
  screen with the mouse to steer). Bends throw the kart wide; the
  grass and the lantern fence slow you down.
- **Drift** with SHIFT through a bend and release for a mini-turbo —
  blue smoke means it is charged.
- **Item boxes** in five rows around the circuit roll one of four
  items, weighted by position: 🌶 Sambal Boost, 🫧 Bubble Shield,
  🥥 Coconut Slick dropped behind you, and the 🏮 Lantern Star that
  makes you untouchable. SPACE (or clicking the item slot) uses it.
- **Chili boost pads**, coconut hazards, rival AI that brakes for
  bends, takes the racing line, uses its items and rubber-bands just
  enough to keep the pack honest.
- Live position and lap counter, minimap with every kart, speedometer,
  standings strip, lap and best-lap times, three rival difficulties,
  pause, restart, and synthesised sound (engine, drift, items, a pluck
  loop) — no audio files, no network, system fonts.

## Play

Static files, no build step:

- `node serve.ts` and visit http://localhost:8080, or serve `game/`
  with any static file server and open it in a desktop browser

Add `?selftest=1` to run the built-in proof of the track geometry,
lap counting, item rules and standings. `?shot=cover|grid|items|finish`
freezes the staged race moments used for the entry screenshots.

## Layout

- `game/src/track.js` — the harbour circuit spline, scenery, item rows
- `game/src/karts.js` — racers, items, standings, AI pace and lines
- `game/src/main.js` — race director: input, physics, collisions, laps
- `game/src/render.js` — bay, asphalt, stalls, karts, HUD, screens
- `game/src/audio.js` — WebAudio engine, effects and music loop
- `game/src/selftest.js` — the `?selftest=1` checks
- `main.ts` — hands `game/` and `screenshots/` in with a dossier

MIT licensed. All art and sound are drawn and synthesised in code.
