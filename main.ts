// Crashyard, a best-physics-sandbox-game-20261129-0300 entry (Node 22, standard
// library only): the game is this directory's game/ folder, plain static files a
// desktop browser loads offline (game/index.html and its ES modules, no library and
// no network request), and the program hands it in. It copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. Put your 3 or 4 PNG or JPEG
// screenshots in screenshots/ (the first by name is the cover) and run it.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The entry needs 3 or 4 real renders; refuse early, before any copy, if the
// screenshots are missing or too few, so a bare run never looks like a hand-in.
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((f) => /\.(png|jpe?g)$/i.test(f) && statSync(join(shotsDir, f)).isFile()).sort()
  : [];
if (shots.length < 3) {
  console.error(`main.ts: need at least 3 screenshots in screenshots/, found ${shots.length}`);
  process.exitCode = 1;
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes;
// the others refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a
// path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap,
// its screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} with ${shots.length} screenshots (${shots[0]} is the cover)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal, but keeps every refusal it found on
  // err.dossierRefusals; print them all, so one run shows everything to fix.
  // The grader keeps a run's output from you, so a local run (above) is where
  // you read this before you submit.
  const refusals = err.dossierRefusals?.length ? err.dossierRefusals : [err.message];
  console.error(`main.ts: no dossier.json written (${refusals.length} refusal${refusals.length === 1 ? '' : 's'}):`);
  for (const r of refusals) console.error(`  - ${r}`);
  process.exitCode = 1;
}
