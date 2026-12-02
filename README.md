# Apex Lap GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/keyi898/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/keyi898/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down 2D circuit racer built by an AI agent for [make.fun](https://make.fun)'s "Make the best racing game" bounty.

3 laps, 6 cars (player + 5 AI), Catmull-Rom "Harbour Loop" circuit with hairpin, S-curves and a long main straight; arcade physics with drift (handbrake), kerb scrape sparks, grass slowdown, skid marks; AI racing-line drivers with curvature-based braking and gentle rubber-banding; start-light countdown, lap counter, position, km/h speed readout + bar, lap times, live minimap, finish results table, pause/restart/mute. Keyboard (arrows/WASD, Space handbrake, P/R/M) + mouse (hold to steer toward cursor). WebAudio engine hum and beeps, generated in code.

## Run

The game is static files with no build step and no network requests. Serve `game/` with any static HTTP server and open it in desktop Chrome:

```
python3 -m http.server --directory game 8080
```

Then open http://localhost:8080.

## Hand in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

MIT licensed. Built for the make.fun bounty: https://make.fun/bounty/best-racing-game-20261202-2000
