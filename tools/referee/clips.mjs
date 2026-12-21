// Lists the referee's recordings for the game: run `pnpm referee:clips` after adding or removing
// files in apps/web/public/voice/referee. Each file is named after its clip (see
// docs/referee-script.md), with extra takes as `<clip>_2`, `<clip>_3` and so on.
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/voice/referee');
const AUDIO = new Set(['.mp3', '.wav', '.ogg', '.m4a']);

const clips = {};
const skipped = [];
for (const file of readdirSync(DIR).sort()) {
  const ext = extname(file).toLowerCase();
  if (!AUDIO.has(ext)) continue;
  const base = file.slice(0, -ext.length);
  const id = base.replace(/_\d+$/, '');
  if (!/^[a-z0-9-]+$/.test(id)) {
    skipped.push(file);
    continue;
  }
  (clips[id] ??= []).push(file);
}
const sorted = Object.fromEntries(Object.entries(clips).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(resolve(DIR, 'clips.json'), `${JSON.stringify(sorted, null, 2)}\n`);

const takes = Object.values(sorted).reduce((n, f) => n + f.length, 0);
console.log(`${Object.keys(sorted).length} clips (${takes} files) listed in clips.json.`);
if (skipped.length)
  console.log(`Skipped (names must be lower case letters, digits and hyphens): ${skipped.join(', ')}`);
console.log('Run `pnpm test` to check every clip is one the game asks for.');
