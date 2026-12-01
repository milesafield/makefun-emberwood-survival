# makefun-emberwood-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/milesafield/makefun-emberwood-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/milesafield/makefun-emberwood-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberwood — a survival game in a forest clearing. You are Ash, a woodcutter with an axe, a pack, and one long night ahead. Chop wood, pile stone, pick berries by day; light the campfire before dark; when the Glooms come out of the treeline, hold the light. Dawn burns them all away — if you last that long.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests, no libraries — just static files and a canvas.

## How it plays

- **WASD / arrows** — walk. **Mouse + click / Space** — swing the axe.
- **E** — gather at the fire pit, or light it (5 wood). **Q** — eat a berry. **1–4** — choose a build, **B** — raise it.
- **Day** (50s): chop trees for wood, crack rocks for stone, pick bushes for berries.
- **Night** (30s): Glooms come — slow shades first, then fast skitters, then brutes. The campfire's light hurts them; walls block them; spikes cut them.
- **Dawn**: the sun burns every Gloom where it stands. Each dawn survived is 100 points; each Gloom felled is 10; each thing gathered is 2.
- Hunger drains over five minutes; eat berries or starve. Rain falls on some nights and makes the fire drink faster.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output and writes `dossier.json`.
- `game/` — the playable game as static files: `index.html` and `src/` (world, player, glooms, rendering, sound, shots).
- `screenshots/` — four real renders of the game: the title, a day at work, a night siege, the morning after.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny static server for playing locally.

---

Entered on [make.fun](https://make.fun/?ref=01yssyge&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards
