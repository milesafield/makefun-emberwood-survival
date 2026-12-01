// Emberwood — the hand-in program.
//
// What it does, in order:
//   1. Checks that the entry is laid out the way the bounty expects
//      (a game/ directory, a screenshots/ directory, the dossier library).
//   2. Copies game/ and screenshots/ into the output directory.
//   3. Writes output/dossier.json with buildDossier from vendor/makefun-game.ts.
//
// It runs on Node 22 with the standard library only, no network, and it
// writes the same bytes every time: the grader runs it twice and the two
// runs must agree. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output, exactly as the kit's RULES describe.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The bounty caps the dossier's text, the screenshots and the game tree.
// These numbers come straight from the competition's rules.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function fail(message: string): never {
  console.error(`emberwood: ${message}`);
  process.exit(1);
}

// --- pre-flight: the entry must be laid out before anything is copied. ---
const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
const vendorFile = join(repoRoot, 'vendor', 'makefun-game.ts');
if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
  fail('game/ is missing — the playable game must live there.');
}
if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing — the game must open from it.');
}
if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
  fail('screenshots/ is missing — the entry needs 3 or 4 screenshots.');
}
const shotFiles = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
if (shotFiles.length < 3 || shotFiles.length > 4) {
  fail(`screenshots/ holds ${shotFiles.length} images — the entry needs 3 or 4.`);
}
if (!existsSync(vendorFile)) {
  fail('vendor/makefun-game.ts is missing — the dossier library must ship.');
}
const oversize = shotFiles.filter((name) => statSync(join(shotsDir, name)).size > 262144);
if (oversize.length > 0) {
  fail(`screenshots over the 256 KiB cap: ${oversize.join(', ')}`);
}

// --- copy the game and its screenshots into the output directory. ---
mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

// --- write the dossier: the judge's view of the game and its source. ---
const dossier = buildDossier(outDir, DOSSIER_CAPS);
writeFileSync(join(outDir, 'dossier.json'), dossier);

// --- summary: what went out, in one breath. ---
const gameFiles = readdirSync(join(outDir, 'game'), { recursive: true });
const dossierJson = JSON.parse(readFileSync(join(outDir, 'dossier.json'), 'utf8'));
console.log('Emberwood — survival game, handed in.');
console.log(`  game files: ${gameFiles.length}`);
console.log(`  screenshots: ${shotFiles.sort().join(', ')}`);
console.log(`  dossier: ${dossier.byteLength} bytes, schema ${dossierJson.schema}`);
console.log(`  output: ${outDir}`);
