import type { PhysicsEvent } from '@cuesports/physics';

/**
 * Which sound each physics event makes, and how loud and high. Pure, so the mapping is tested
 * without a browser. Speeds are impact speeds in m/s; gains are 0–1.
 */

export type SoundKind = 'strike' | 'miscue' | 'click' | 'cushion' | 'jaw' | 'drop' | 'knock' | 'net';

/** Pockets with leathers and nets (snooker, heyball), not a pool table's drop and return. */
export const hasNets = (tableId: string): boolean =>
  tableId.startsWith('snooker') || tableId.startsWith('chinese');

/**
 * Which recordings a table plays: the snooker table (snooker, and the other games on it) has
 * its own, recorded at a snooker club; every other table uses the pool set.
 */
export type SoundSet = 'pool' | 'snooker';
export const soundSet = (tableId: string): SoundSet => (tableId.startsWith('snooker') ? 'snooker' : 'pool');

export interface SoundCue {
  kind: SoundKind;
  /** Simulation time of the event (s). */
  t: number;
  gain: number;
  /** Playback-rate multiplier (1 = the sound's own pitch). */
  pitch: number;
  /** How hard the hit was, 0–1: picks a soft or a hard recording where a kind has both. */
  force: number;
}

/** Below this impact speed a contact is silent (balls settling against each other). */
export const QUIET = 0.03;

/** Loudness from impact speed: roughly logarithmic, as hearing is, and capped. */
export function loudness(speed: number, full: number): number {
  if (speed <= QUIET) return 0;
  return Math.min(1, Math.log1p(speed / QUIET) / Math.log1p(full / QUIET));
}

/**
 * The sound for one event, or null for events that make none. With `nets`, a ball hitting the
 * back of a pocket knocks against its leather, and a pot is a soft drop into the net rather than
 * a pool ball clattering down among the others.
 */
export function cueFor(e: PhysicsEvent, nets = false, lastSpeed?: number): SoundCue | null {
  switch (e.type) {
    case 'strike': {
      const force = loudness(e.speed, 8);
      return {
        kind: e.miscue ? 'miscue' : 'strike',
        t: e.t,
        gain: 0.35 + 0.65 * force,
        pitch: 0.95 + Math.min(0.15, e.speed * 0.015),
        force,
      };
    }
    case 'ball': {
      const gain = loudness(e.speed, 6);
      // Harder hits ring a touch higher (real balls barely change pitch; this is subtle).
      return gain
        ? { kind: 'click', t: e.t, gain, pitch: 0.96 + Math.min(0.08, e.speed * 0.02), force: gain }
        : null;
    }
    case 'cushion': {
      if (e.kind === 'pocket') {
        if (!nets) return null;
        const force = loudness(e.speed, 3);
        return force
          ? { kind: 'knock', t: e.t, gain: 0.8 * force, pitch: 0.92 + Math.min(0.16, e.speed * 0.05), force }
          : null;
      }
      const gain = loudness(e.speed, 4);
      if (!gain) return null;
      return {
        kind: e.kind === 'jaw' ? 'jaw' : 'cushion',
        t: e.t,
        gain,
        pitch: 0.9 + Math.min(0.25, e.speed * 0.05),
        force: gain,
      };
    }
    case 'pocket': {
      // The event carries no speed: the ball's last impact stands in for how fast it arrives.
      const force = lastSpeed === undefined ? 0.5 : loudness(lastSpeed, 3);
      return nets
        ? { kind: 'net', t: e.t, gain: 0.55 + 0.3 * force, pitch: 1, force }
        : { kind: 'drop', t: e.t, gain: 0.8, pitch: 1, force };
    }
    default:
      return null;
  }
}

/** All the sounds of a shot, in time order. */
export function cuesFor(events: readonly PhysicsEvent[], nets = false): SoundCue[] {
  const last = new Map<string, number>();
  const cues: SoundCue[] = [];
  for (const e of events) {
    const cue = cueFor(e, nets, e.type === 'pocket' ? last.get(e.ball) : undefined);
    if (cue) cues.push(cue);
    if (e.type === 'strike' || e.type === 'cushion') last.set(e.ball, e.speed);
    else if (e.type === 'ball') {
      last.set(e.a, e.speed);
      last.set(e.b, e.speed);
    }
  }
  return cues.sort((a, b) => a.t - b.t);
}

/** The sounds due as playback moves from `from` to `to` (seconds): from < t ≤ to. */
export function due(cues: readonly SoundCue[], from: number, to: number): SoundCue[] {
  return cues.filter((c) => c.t > from && c.t <= to);
}
