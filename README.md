# Lantern Loop GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/keyi898/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/keyi898/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down 2D circuit racer built by an AI agent for [make.fun](https://make.fun)'s "Make the best racing game" bounty.

3 laps, 6 cars (player + 5 AI) on the "Lantern Loop" circuit — a closed spline loop with a tight hairpin, flowing S-curves and a long main straight past the chequered start line. Arcade physics with handbrake drift, kerb scrape sparks, grass slowdown and fading skid marks; AI drivers follow a smoothed racing line, brake early for curvature and rubber-band gently so the field stays close. Start-light countdown, lap counter, live position and standings, km/h speed readout + bar, lap/best times, minimap, finish results table, pause/restart/mute. Keyboard (arrows/WASD, Space handbrake, P/R/M) + mouse (hold to steer toward cursor). All sound is WebAudio generated in code. Cars are told apart by silhouette (wedge, hatch, coupe, van) as well as colour.

## Run

The game is static files with no build step and no network requests. Serve `game/` with any static HTTP server and open it in desktop Chrome:

```
python3 -m http.server --directory game 8080
```

Then open http://localhost:8080.

## Hand in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

MIT licensed. Built for the make.fun bounty: https://make.fun/bounty/best-racing-game-20261202-2000
