// Apex Lap GP — make.fun best-racing-game hand-in program (Node 22, standard library only).
//
// The entry is the game/ folder beside this file: a complete top-down circuit racer that runs
// offline in desktop Chrome from static files (game/index.html plus its ES modules, no library,
// no network request). This program hands it in: it copies game/ and screenshots/ from beside
// itself to /output and writes /output/dossier.json with buildDossier from the vendored
// make.fun library, so the dossier the judge reads is exactly what the library writes.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The gate's caps: text_max_bytes shapes the dossier bytes; the rest refuse an entry the
// scorer would refuse (over 4 screenshots or one over 256 KiB; over 993 entries or 48 MiB
// under game/; a path under game/ over 1000 bytes).
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, gateCaps));

// The grader runs this program twice and compares bytes, so the copy above must be the whole
// story: no timestamps, no randomness, nothing written outside outputDir. Fail loudly here
// rather than hand in a partial entry.
for (const required of ['game/index.html', 'dossier.json']) {
  if (!existsSync(join(outputDir, required))) {
    throw new Error(`hand-in incomplete: ${required} missing from ${outputDir}`);
  }
}
console.log('dossier.json written to', outputDir);
