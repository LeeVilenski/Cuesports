import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../game/career';
import { QSCHOOL_PLAYERS, TOUR_PLAYERS } from '../game/roster';
import { knownClipIds, renderCsv, renderScript, type NameGroup } from './referee-script';

const ROOT = resolve(__dirname, '../../../..');
const SCRIPT = resolve(ROOT, 'docs/referee-script.md');
const CSV = resolve(ROOT, 'docs/referee-script.csv');
const CLIPS = resolve(ROOT, 'apps/web/public/voice/referee/clips.json');

const byName = (a: string, b: string) => a.localeCompare(b);

const NAMES: NameGroup[] = [
  {
    title: 'quick matches',
    note: 'The default names, and the computer in a quick match.',
    names: ['CPU', 'Player 1', 'Player 2'],
  },
  {
    title: 'the circuit',
    note: "The career's local circuit: the first players you meet.",
    names: ROSTER.map((p) => p.name).sort(byName),
  },
  {
    title: 'the tours',
    note: 'The professionals on every tour.',
    names: TOUR_PLAYERS.map((p) => p.name).sort(byName),
  },
  {
    title: 'Q-School',
    note: 'Amateurs met only at Q-School, once a season. The lowest priority.',
    names: QSCHOOL_PLAYERS.map((p) => p.name).sort(byName),
  },
];

describe('the referee script', () => {
  it('is up to date (pnpm referee:script)', () => {
    const md = renderScript(NAMES);
    const csv = renderCsv(NAMES);
    if (process.env.UPDATE_SCRIPT) {
      writeFileSync(SCRIPT, md);
      writeFileSync(CSV, csv);
    }
    expect(readFileSync(SCRIPT, 'utf8')).toBe(md);
    expect(readFileSync(CSV, 'utf8')).toBe(csv);
  });

  it('lists every clip once', () => {
    const files = renderCsv(NAMES)
      .trim()
      .split('\n')
      .slice(1)
      .map((r) => r.split(',')[0]!);
    expect(new Set(files).size).toBe(files.length);
  });
});

describe('the recordings', () => {
  it('are all clips the game asks for (pnpm referee:clips)', () => {
    if (!existsSync(CLIPS)) return;
    const clips = JSON.parse(readFileSync(CLIPS, 'utf8')) as Record<string, string[]>;
    const known = knownClipIds();
    const unknown = Object.keys(clips).filter((id) => !known.has(id) && !id.startsWith('name-'));
    expect(unknown).toEqual([]);
    for (const files of Object.values(clips)) expect(files.length).toBeGreaterThan(0);
  });
});
