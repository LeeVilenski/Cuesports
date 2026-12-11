import { layout, simulate } from '@cuesports/physics';
import type { PhysicsEvent } from '@cuesports/physics';
import { AMERICAN_POOL_9FT } from '@cuesports/shared';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { cueFor, cuesFor, due, hasNets, loudness, QUIET, soundSet, type SoundKind } from './cues';
import { SAMPLES, SET_LEVEL, sampleFiles, takeKeys, wantHard } from './sound';

describe('sound cues', () => {
  it('gets louder with impact speed, silent when settling', () => {
    expect(loudness(QUIET / 2, 6)).toBe(0);
    expect(loudness(0.5, 6)).toBeLessThan(loudness(3, 6));
    expect(loudness(50, 6)).toBe(1);
  });

  it('maps each kind of event', () => {
    expect(cueFor({ type: 'strike', t: 0, ball: 'cue', speed: 4, miscue: true })!.kind).toBe('miscue');
    expect(cueFor({ type: 'ball', t: 1, a: 'cue', b: '1', speed: 2 })!.kind).toBe('click');
    expect(cueFor({ type: 'ball', t: 1, a: 'cue', b: '1', speed: 0.001 })).toBeNull();
    const jaw = cueFor({ type: 'cushion', t: 1, ball: '1', segment: 's', kind: 'jaw', speed: 1 });
    expect(jaw!.kind).toBe('jaw');
    expect(cueFor({ type: 'pocket', t: 2, ball: '1', pocket: 'top-right' })!.kind).toBe('drop');
    expect(cueFor({ type: 'state', t: 2, ball: '1', from: 'sliding', to: 'rolling' })).toBeNull();
  });

  it('gives a real break a strike first and plenty of clicks', () => {
    const t = AMERICAN_POOL_9FT;
    const r = simulate(
      t,
      layout(t, 'nine-ball', 2),
      { ball: 'cue', aim: 0, elevation: 0, tip: { a: 0, b: 0 }, speed: 8 },
      { sampleRate: 0 },
    );
    const cues = cuesFor(r.events);
    expect(cues[0]!.kind).toBe('strike');
    expect(cues.filter((c) => c.kind === 'click').length).toBeGreaterThan(5);
    expect(cues.every((c, i) => i === 0 || c.t >= cues[i - 1]!.t)).toBe(true);
    // Every sound is due exactly once as playback steps through.
    let n = 0;
    for (let s = 0; s < r.duration + 0.1; s += 1 / 60) n += due(cues, s, s + 1 / 60).length;
    expect(n + due(cues, -1, 0).length).toBe(cues.length);
  });
});

describe('synthesised sounds', () => {
  it('are short, clean and loud enough', async () => {
    const { synth } = await import('./synth');
    for (const kind of ['click', 'strike', 'miscue', 'cushion', 'jaw', 'drop'] as const) {
      const x = synth(kind, 44100);
      expect(x.length).toBeGreaterThan(1000);
      expect(x.length).toBeLessThan(44100);
      let peak = 0;
      for (const v of x) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThanOrEqual(1);
      // Each sound dies away by its end.
      expect(Math.abs(x[x.length - 1]!)).toBeLessThan(0.05);
    }
  });
});

describe('net pockets', () => {
  it('a snooker pot drops into the net, and a hard one knocks the leather first', () => {
    const events = [
      { type: 'cushion', t: 1, ball: 'red1', segment: 's', kind: 'pocket', speed: 2 },
      { type: 'pocket', t: 1.1, ball: 'red1', pocket: 'tl' },
    ] as PhysicsEvent[];
    expect(cuesFor(events, true).map((c) => c.kind)).toEqual(['knock', 'net']);
    // A pool table's pocket: the drop recording, and no knock.
    expect(cuesFor(events).map((c) => c.kind)).toEqual(['drop']);
    expect(hasNets('snooker-12ft')).toBe(true);
    expect(hasNets('american-pool-9ft')).toBe(false);
  });
});

describe('snooker recordings', () => {
  it('play on the snooker table only', () => {
    expect(soundSet('snooker-12ft')).toBe('snooker');
    expect(soundSet('english-pool-7ft')).toBe('pool');
    expect(soundSet('chinese-8ball-9ft')).toBe('pool');
  });

  it('pick soft takes for gentle hits and hard ones for firm hits', () => {
    expect(wantHard(0.1, () => 0)).toBe(false);
    expect(wantHard(0.9, () => 0.999)).toBe(true);
    // In between, a mix.
    expect(wantHard(0.55, () => 0.2)).toBe(true);
    expect(wantHard(0.55, () => 0.8)).toBe(false);
  });

  it('a pot is soft or hard by how fast the ball last hit something', () => {
    const pot = (speed: number) =>
      cuesFor(
        [
          { type: 'ball', t: 0.5, a: 'cue', b: 'red1', speed },
          { type: 'pocket', t: 1.1, ball: 'red1', pocket: 'tl' },
        ] as PhysicsEvent[],
        true,
      ).find((c) => c.kind === 'net')!;
    expect(pot(0.3).force).toBeLessThan(pot(3).force);
    expect(pot(0.3).gain).toBeLessThan(pot(3).gain);
  });

  it('names a file for every take, and every file is there', () => {
    const dir = resolve(__dirname, '../../public');
    for (const set of ['pool', 'snooker'] as const)
      for (const kind of Object.keys(SAMPLES[set]) as SoundKind[]) {
        const files = sampleFiles(set, kind);
        expect(files.length).toBeGreaterThan(0);
        for (const f of files) expect(existsSync(resolve(dir, f.path)), f.path).toBe(true);
      }
    expect(sampleFiles('snooker', 'net').filter((f) => f.hard).length).toBe(12);
  });
});

describe('snooker table sounds', () => {
  it('only ever come from the club recordings', () => {
    const kinds: SoundKind[] = ['strike', 'miscue', 'click', 'cushion', 'jaw', 'knock', 'net'];
    for (const kind of kinds) {
      const keys = takeKeys('snooker', kind);
      expect(keys).toHaveLength(1);
      const [set, recorded] = keys[0]!.split('/') as ['snooker', SoundKind];
      expect(set).toBe('snooker');
      expect(SAMPLES.snooker[recorded], kind).toBeDefined();
    }
    // Pool tables still fall back to the synthesised sounds.
    expect(takeKeys('pool', 'cushion')).toEqual(['pool/cushion', 'synth/cushion']);
  });
});

describe('snooker levels', () => {
  it('plays cushions at 60%, and a hard pot much louder than a gentle one', () => {
    expect(SET_LEVEL.snooker.cushion).toBe(0.6);
    expect(SET_LEVEL.pool.cushion).toBeUndefined();
    const pot = (speed: number) =>
      cuesFor(
        [
          { type: 'cushion', t: 1, ball: 'red1', segment: 's', kind: 'pocket', speed },
          { type: 'pocket', t: 1.05, ball: 'red1', pocket: 'tl' },
        ] as PhysicsEvent[],
        true,
      ).find((c) => c.kind === 'net')!;
    expect(pot(4).gain / pot(0.1).gain).toBeGreaterThan(1.7);
  });
});
