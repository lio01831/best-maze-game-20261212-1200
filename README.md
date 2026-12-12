# Lanterndeep

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/lio01831/best-maze-game-20261212-1200/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/lio01831/best-maze-game-20261212-1200/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

An original maze game built for the [make.fun best maze game bounty](https://make.fun/c/best-maze-game-20261212-1200).

Eight dark mazes, one lantern. Explore carved-stone corridors by lantern
light while the map fills in as you go. Fetch golden keys to open iron gates
that bar the way out, chalk the junctions you fear, burn a compass hint when
you are truly lost, and reach the glowing teal door before your oil runs
thin. Every run is timed and counted — beat par for three stars.

## Play

The game is static files under `game/` with no build step and no network
requests. Serve it with any static HTTP server, or:

```sh
node serve.ts
# then open http://localhost:8080
```

Controls: WASD / arrow keys to walk, Shift to sprint, click a mapped cell to
walk there, C for a chalk mark, H for a compass hint, mouse wheel to zoom,
P to pause, M to mute.

## How it is built

Plain JavaScript ES modules on a 2D canvas, split by job under
`game/src/`: maze generation and route-finding (`maze.js`), movement and
collision (`player.js`), lantern-lit rendering (`render.js`), the filling
minimap (`minimap.js`), HUD and panels (`hud.js`), synthesized sound
(`audio.js`), input (`input.js`), tuning (`config.js`) and screenshot
staging (`staging.js`). Mazes are seeded, so each depth is the same maze on
every visit and its par time means something. All art and sound are drawn
and synthesized in code; there are no external assets.

`main.ts` (Node 22, standard library only) hands the entry in: it copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`
with the kit's `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
