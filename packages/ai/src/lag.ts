import { cloneBall, simulate, type BallState, type ShotInput, type ShotResult } from '@cuesports/physics';
import { Rng, type TableSpec, type Vec2 } from '@cuesports/shared';
import { withErrors } from './ai';
import { skillWith, type Traits } from './skill';

/**
 * The lag for the break: each player sends a ball from behind the head string to the foot cushion
 * and back, and the one that stops nearer the head cushion chooses who breaks (here: breaks). A lag
 * is lost by a ball that is potted, touches a side cushion, never reaches the foot cushion, reaches
 * it more than once, or runs into the other ball.
 */
export interface LagOutcome {
  /** Whether the lag was a fair one. */
  ok: boolean;
  /** How far the ball stopped from the head cushion, in metres. */
  distance: number;
  /** Why it lost, when it did. */
  fault?: string;
}

/** Where each lagger's ball starts: just behind the head string, either side of the middle. */
export function lagSpot(table: TableSpec, which: 0 | 1, headX: number): Vec2 {
  return { x: headX - 0.08, y: (which === 0 ? 1 : -1) * table.playfield.width * 0.2 };
}

/** Judges one lag shot of the ball `id`. */
export function judgeLag(table: TableSpec, result: ShotResult, id: string): LagOutcome {
  const ball = result.final.find((b) => b.id === id);
  const hl = table.playfield.length / 2;
  const distance = ball ? Math.max(0, ball.pos.x + hl - ball.radius) : Infinity;
  const fault = (why: string): LagOutcome => ({ ok: false, distance, fault: why });
  if (!ball || ball.state === 'pocketed') return fault('went in a pocket');
  let foot = false;
  for (const e of result.events) {
    if (e.type === 'ball' && (e.a === id || e.b === id)) return fault('hit the other ball');
    if (e.type !== 'cushion' || e.ball !== id) continue;
    if (e.segment.startsWith('rail:top') || e.segment.startsWith('rail:bottom'))
      return fault('touched a side cushion');
    if (e.segment.startsWith('rail:right')) {
      if (foot) return fault('hit the far cushion twice');
      foot = true;
    }
  }
  if (!foot) return fault('never reached the far cushion');
  return { ok: true, distance };
}

/** Who wins: 0 or 1, or null for a lag again (both lost, or dead level). */
export function lagWinner(a: LagOutcome, b: LagOutcome): 0 | 1 | null {
  if (!a.ok && !b.ok) return null;
  if (!a.ok) return 1;
  if (!b.ok) return 0;
  if (Math.abs(a.distance - b.distance) < 0.002) return null;
  return a.distance < b.distance ? 0 : 1;
}

/**
 * The computer's lag: the pace that brings the ball back to rest about a ball's width off the head
 * cushion (found by simulating it), struck with the player's own errors.
 */
export function lagShot(
  table: TableSpec,
  ball: BallState,
  level: number,
  seed: number,
  traits?: Partial<Traits>,
): ShotInput {
  const hl = table.playfield.length / 2;
  const want = -hl + ball.radius * 2.5;
  const alone = [cloneBall(ball)];
  const shotAt = (speed: number): ShotInput => ({
    ball: ball.id,
    aim: 0,
    elevation: 0,
    tip: { a: 0, b: 0 },
    speed,
  });
  // Faster comes back further, until it hits the head cushion (and then may run the length of the
  // table again, so a ball that reaches the head cushion counts as too fast): find the pace by halving.
  let lo = 0.5;
  let hi = 9;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const r = simulate(table, alone, shotAt(mid), { sampleRate: 0, maxTime: 60 });
    const end = r.final[0]!;
    const back = r.events.some((e) => e.type === 'cushion' && e.segment.startsWith('rail:right'));
    const head = r.events.some((e) => e.type === 'cushion' && e.segment.startsWith('rail:left'));
    if (head) hi = mid;
    else if (!back || end.pos.x > want) lo = mid;
    else hi = mid;
  }
  return withErrors(shotAt((lo + hi) / 2), skillWith(level, traits), new Rng(seed));
}
