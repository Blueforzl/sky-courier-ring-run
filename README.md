# Sky Courier: Ring Run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Blueforzl/sky-courier-ring-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Blueforzl/sky-courier-ring-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A dawn mail run over a river valley. Thread the glowing delivery rings to
keep the clock and the fuel gauge alive, drop parcels onto painted target
fields, and mind the windmills.

## Play

Serve the `game/` folder with any static HTTP server and open it in a
desktop browser, for example:

```sh
npx serve game
# or: python3 -m http.server -d game 8080
```

No build step, no network requests, no external assets — all art is drawn
on canvas and all sound is synthesised with WebAudio.

## Controls

- **← → / A D / mouse** — bank and turn
- **↑ ↓ / W** — climb and descend
- **Shift / Ctrl (or S)** — throttle up / ease off
- **Space** — drop a parcel (lead the target: it keeps your speed)
- **P** — pause · **M** — mute · **R** — restart after a sortie

## Scoring

- Threading a ring: 500 points, plus a centre bonus and combo bonus,
  **+4 seconds** and **+7 fuel**. Missing one costs 150 and breaks combo.
- A parcel on the target field: 900 points (1,400 for a bullseye), +3 s.
- Scraping the ground or clipping a tower damages the hull.
- The sortie ends when the delivery clock, the fuel, or the hull runs out.
  Rings tighten, towers crowd in, and the engine finds more speed the
  further down the valley you get.

Altitude, speed and heading are on the lit instrument panel, with a
guidance arrow and distance readout for the next ring.

## Layout

- `game/index.html` — page shell
- `game/src/state.js` — constants, seeded RNG, run state, difficulty
- `game/src/world.js` — valley generation (rings, towers, drop fields, clouds)
- `game/src/input.js` — keyboard and mouse control
- `game/src/audio.js` — synthesised engine and effects
- `game/src/render.js` — chase-camera scene renderer
- `game/src/hud.js` — instruments, banners, title and results screens
- `game/src/main.js` — flight model, scoring, game loop, screenshot scenes
- `main.ts` — copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` via `vendor/makefun-game.ts`

Screenshot scenes are deterministic: `?shot=flight|title|ring|end&seed=N`.
