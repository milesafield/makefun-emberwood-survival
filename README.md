# Emberwood

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/milesafield/makefun-emberwood-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/milesafield/makefun-emberwood-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberwood is a top-down survival game: you are Ash, a lone woodcutter in a haunted forest clearing. Gather wood, stone and berries by day, light the campfire before dusk, build torches, walls and spike traps — and hold the firelight through nights of shadow creatures that will not cross it. Some nights bring rain. Health, hunger, a small inventory, a day-night cycle, waves that grow each night, and a score of nights survived.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network: plain static files under game/, Canvas 2D, sounds synthesized in code with the Web Audio API.

## Controls

- WASD / arrows — move; mouse — aim
- Click / Space — swing the axe: chop trees, mine rocks, pick berries, fight glooms
- E — light the campfire / add wood to the fire
- Q — eat a berry
- 1–4 — choose a build (campfire, torch, wall, spikes), click to place it
- P / Esc — pause

## The loop

Day is for gathering; dusk is the warning; night is the test. The campfire burns one wood every 25 seconds — feed it, or the dark comes in. Torches buy small pools of light, walls buy time, spikes buy damage. Eat to keep hunger up, or your health drains with it. Each dawn the glooms burn away and the forest regrows a little. How many nights can you hold?

---

<sub>Entered on [make.fun](https://make.fun/?ref=01yssyge&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
