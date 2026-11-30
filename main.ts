// Emberwood — a make.fun best-survival-game entry (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library, no network request). You are Ash, a
// lone woodcutter in a haunted forest clearing: gather wood, stone and berries by day, light
// the campfire before dusk, build torches, walls and spike traps, and hold the firelight
// through nights of shadow creatures that will not cross it. Health, hunger, a small
// inventory, a day-night cycle with rainy nights, waves that grow each night, and a score of
// nights survived.
//
// This program hands the game in: it copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Before it writes anything it checks that the game and the screenshots are
// actually here and readable, and it prints a short summary of what it handed in so a local
// run shows the result before submission.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in
// game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every problem with the game and screenshots found before copying, one line each. */
function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens)');
  }
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds the 3 or 4 screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length < 3) problems.push(`screenshots/ holds ${shots.length} image(s), need 3 or 4`);
    if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images, at most 4`);
    for (const name of shots) {
      if (!lstatSync(join(shotsDir, name)).isFile()) {
        problems.push(`screenshots/${name} is not a plain file`);
        continue;
      }
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes.toLocaleString('en-US')} bytes (max 256 KiB)`);
    }
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  console.error('main.ts: refusing to hand in Emberwood:');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

// ---- summary: what this run handed in ----
{
  const shots = readdirSync(join(out, 'screenshots')).filter((name) => !name.startsWith('.')).sort();
  const gameFiles = readdirSync(join(out, 'game'), { recursive: true });
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  console.log(`Emberwood handed in: game/ (${gameFiles.length} entries), screenshots/ (${shots.join(', ')}), dossier.json (${dossierBytes.toLocaleString('en-US')} bytes).`);
}
