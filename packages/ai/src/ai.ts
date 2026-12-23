import {
  applyStrike,
  cloneBall,
  cueClearElevation,
  simulate,
  type BallState,
  type ShotInput,
} from '@cuesports/physics';
import {
  canPlaceCueBall,
  headStringX,
  isSnookered,
  theD,
  type Judgement,
  type SnookerState,
  type Ruleset,
  type ShotDeclaration,
  type Turn,
} from '@cuesports/rules';
import { dot2 as dot, Rng, type TableSpec, type Vec2 } from '@cuesports/shared';
import {
  ballsOn,
  bestPotEase,
  len,
  pathClear,
  positionValue,
  potEase,
  shotDifficulty,
  potLine,
  sub,
  unit,
  type PotLine,
} from './geometry';
import { skillWith, type SkillProfile, type Traits } from './skill';
import { snookerSituation } from './snooker-plan';

/**
 * Shot search: generate candidate shots (pots, safeties, breaks, cue-ball placements), simulate each
 * with the real physics and judge it with the real rules, score the outcome, then play the best one
 * with the player's errors applied. Runs anywhere (tests, a Web Worker); the same seed gives the same
 * choice.
 */

export interface AiInput<S = unknown, O = unknown> {
  ruleset: Ruleset<S, O>;
  options: O;
  state: S;
  turn: Turn;
  balls: BallState[];
  /** The AI's player index. */
  me: number;
  level: number;
  seed: number;
  /** Table used for simulation (cloth speed may differ from the ruleset's table). */
  simTable?: TableSpec;
  /** Thinking budget in milliseconds. */
  budgetMs?: number;
  /**
   * Personality, −1 to 1: how much the player minds leaving the opponent a chance. Positive is
   * attacking (goes for pots and doesn't fear the next shot), negative is cautious (plays safe
   * sooner). 0 by default.
   */
  attack?: number;
  /** What sets this player apart from others at the level (skill.ts). */
  traits?: Partial<Traits>;
  /** How big this shot is, 0 (ordinary) to 1 (the ball for the match): errors grow with it. */
  pressure?: number;
  /** Play the chosen shot exactly, without the player's errors (tests and diagnostics). */
  perfect?: boolean;
  /**
   * Shots this player already tried from this very position that failed to hit a ball on (the balls
   * were replaced after a miss). It tries something else, and takes more care over it.
   */
  failed?: ShotInput[];
  now?: () => number;
}

export interface AiShot {
  /** The shot as played, with the player's errors. */
  shot: ShotInput;
  /** The shot the player meant to play. */
  intended: ShotInput;
  decl: ShotDeclaration;
  /** Where to put the cue ball first (ball in hand). */
  place?: Vec2;
  /** What the AI meant to do, for the HUD ("pot the 3 in the top-right corner"). */
  label: string;
  score: number;
  /** Candidates evaluated. */
  considered: number;
}

/** What a shot means to do: the ball to drop, and the balls it moves (null: any). */
interface Plan {
  pot: string;
  moves: readonly string[] | null;
}

interface Candidate {
  shot: ShotInput;
  decl: ShotDeclaration;
  place?: Vec2;
  label: string;
  /** How promising it looks before simulating (pots: how easy, first variants first). */
  prior?: number;
  /** How hard it is to execute, as a multiple of the player's errors (pots; 1 otherwise). */
  difficulty?: number;
  /** Pots and plants: the ball meant to drop, and the balls the plan moves (the rest should not). */
  plan?: Plan;
}

/**
 * The physics step for the search: three times the game's. It runs about 3.5 times faster, and the
 * balls end up within a millimetre or two of where the game's step puts them (no pot changes in
 * testing), far inside even the best player's own errors. More shots looked at beats precision.
 */
const SEARCH_DT = 0.003;

const STRIKE_TO_BALL = 1.33; // cue speed → ball speed for a centre hit (approximately)
const MIN_CUE = 0.6;
const MAX_CUE = 9;

/** The ball this player strikes. */
const cueOf = (i: AiInput): string => i.turn.cueBall ?? 'cue';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Cue speed to get the object ball to the pocket with a little to spare. */
function potSpeed(table: TableSpec, line: PotLine): number {
  const g = 9.81;
  const mr = table.cloth.rollFriction;
  const ms = table.cloth.slideFriction;
  // Object ball arrives at the pocket at about 0.6 m/s.
  const vObj = Math.sqrt(0.36 + 2 * mr * g * line.d2 * 1.3);
  // Cue ball at contact (cut shots pass on cos(cut) of the speed).
  const vHit = vObj / Math.max(0.25, Math.cos(line.cut)) / 0.97;
  // Lost on the way: sliding, then rolling.
  const vStart = Math.sqrt(vHit * vHit + 2 * (ms * 0.3 + mr) * g * line.d1);
  return clamp(vStart / STRIKE_TO_BALL, MIN_CUE, MAX_CUE);
}

const isSnooker = (r: Ruleset<unknown, unknown>) => r.id === 'snooker';

function snookerBreakOff(input: AiInput): boolean {
  if (!isSnooker(input.ruleset as Ruleset<unknown, unknown>) || input.turn.ballInHand !== 'in-d')
    return false;
  const reds = input.balls.filter((b) => b.id.startsWith('red') && b.state !== 'pocketed');
  if (reds.length < 6) return false;
  const pink = input.balls.find((b) => b.id === 'pink');
  return !!pink && reds.every((r) => Math.hypot(r.pos.x - pink.pos.x, r.pos.y - pink.pos.y) < 0.35);
}

function declFor(input: AiInput, target: string, pocket: string | null, safety: boolean): ShotDeclaration {
  const t = input.turn;
  if (t.mustCall) return safety || !pocket ? { safety: true } : { call: { ball: target, pocket } };
  if (t.mustNominate) return { nominate: target };
  return {};
}

/** "red3" → "red", "y2" → "yellow", "7" → "7". */
const ballName = (id: string): string =>
  /^red\d+$/.test(id) ? 'red' : /^r\d+$/.test(id) ? 'red' : /^y\d+$/.test(id) ? 'yellow' : id;

const describePocket = (id: string) =>
  id
    .replace('-', ' ')
    .replace('side', 'side pocket')
    .replace(/(left|right)$/, '$1 corner');

interface Contact {
  place: Vec2;
  aim: number;
  target: BallState;
}

/**
 * Ball in hand: places to put the cue ball from which it can reach a free contact point on a ball on,
 * even when that ball sits in a cluster and cannot be hit full in the face.
 */
function contactSpots(input: AiInput, rulesTable: TableSpec, max = 12): Contact[] {
  const zone = input.turn.ballInHand;
  if (zone === 'none') return [];
  const cue = input.balls.find((b) => b.id === cueOf(input))!;
  const live = input.balls.filter((b) => b.state !== 'pocketed' && b.id !== cueOf(input));
  const ids = input.turn.targets.length ? input.turn.targets : live.map((b) => b.id);
  const out: Contact[] = [];
  const N = 24;
  for (const t of live.filter((b) => ids.includes(b.id)).slice(0, 3)) {
    const D = cue.radius + t.radius;
    for (let k = 0; k < N; k++) {
      const th = (k / N) * 2 * Math.PI;
      const ghost = { x: t.pos.x + Math.cos(th) * D, y: t.pos.y + Math.sin(th) * D };
      // The cue ball must fit at the contact point.
      if (live.some((o) => o !== t && len(sub(o.pos, ghost)) < cue.radius + o.radius - 1e-6)) continue;
      for (const phi of [0, 0.6, -0.6, 1.1, -1.1])
        for (const L of [0.35, 0.7]) {
          const place = {
            x: ghost.x + Math.cos(th + phi) * L,
            y: ghost.y + Math.sin(th + phi) * L,
          };
          if (!canPlaceCueBall(rulesTable, input.balls, zone, place)) continue;
          if (!pathClear(input.balls, place, ghost, cue.radius, [cue.id, t.id])) continue;
          // The cue ball must meet this ball before grazing it anywhere else on the way in.
          const toT = len(sub(t.pos, place));
          const dir = unit(sub(ghost, place));
          const along = (t.pos.x - place.x) * dir.x + (t.pos.y - place.y) * dir.y;
          if (toT < D || along <= 0) continue;
          out.push({ place, aim: Math.atan2(ghost.y - place.y, ghost.x - place.x), target: t });
          break;
        }
    }
  }
  // Spread the picks around the ball rather than taking neighbours.
  if (out.length <= max) return out;
  const step = out.length / max;
  return Array.from({ length: max }, (_, i) => out[Math.floor(i * step)]!);
}

/**
 * Candidate positions for the cue ball when it can be placed: first spots with a pot on, then spots
 * with a clear line to a ball on (for safeties and kicks), so there is always a legal shot to find.
 */
function placements(
  input: AiInput,
  rulesTable: TableSpec,
  lines: { target: BallState; pocket: string }[],
): Vec2[] {
  const zone = input.turn.ballInHand;
  const cue = input.balls.find((b) => b.id === cueOf(input))!;
  const ok = (p: Vec2) => canPlaceCueBall(rulesTable, input.balls, zone, p, cueOf(input));
  const live = input.balls.filter((b) => b.state !== 'pocketed' && b.id !== cueOf(input));
  const targetIds = input.turn.targets.length ? input.turn.targets : live.map((b) => b.id);
  const targetBalls = live.filter((b) => targetIds.includes(b.id));
  const ballsWith = (p: Vec2) => input.balls.map((b) => (b.id === cueOf(input) ? { ...b, pos: p } : b));
  const potsFrom = (p: Vec2) => {
    const balls = ballsWith(p);
    const c = { ...cue, pos: p };
    return lines.some(({ target, pocket }) => {
      const pk = rulesTable.pockets.find((x) => x.id === pocket)!;
      return potLine(rulesTable, balls, c, target, pk) !== null;
    });
  };
  const clearTo = (p: Vec2) =>
    targetBalls.some((t) => pathClear(input.balls, p, t.pos, cue.radius, [cue.id, t.id]));

  const raw: Vec2[] = [];
  if (zone === 'anywhere') {
    for (const { target, pocket } of lines) {
      const p = rulesTable.pockets.find((x) => x.id === pocket)!;
      const dir = unit(sub(p.position, target.pos));
      for (const back of [0.25, 0.45]) {
        for (const turn of [0, 0.3, -0.3]) {
          const c = Math.cos(turn);
          const s = Math.sin(turn);
          const d = { x: dir.x * c - dir.y * s, y: dir.x * s + dir.y * c };
          raw.push({
            x: target.pos.x - d.x * (back + 2 * cue.radius),
            y: target.pos.y - d.y * (back + 2 * cue.radius),
          });
        }
      }
    }
  } else {
    // Restricted zone (behind the head string, in baulk, in the D): try a grid.
    const hw = rulesTable.playfield.width / 2 - cue.radius;
    const d = theD(rulesTable);
    const xs = d
      ? [d.centre.x - 0.02, d.centre.x - d.radius * 0.5]
      : [-rulesTable.playfield.length / 2 + 0.25, -rulesTable.playfield.length / 3];
    const span = d ? d.radius * 0.9 : hw * 0.8;
    for (const x of xs) for (const f of [-1, -0.5, 0, 0.5, 1]) raw.push({ x, y: f * span });
  }
  raw.push(...contactSpots(input, rulesTable).map((c) => c.place));
  const legal = raw.filter(ok);
  const potting = legal.filter(potsFrom);
  const clear = legal.filter((p) => !potting.includes(p) && clearTo(p));
  const rest = legal.filter((p) => !potting.includes(p) && !clear.includes(p));
  // Pot spots first; keep a few clear-line spots even then, for safeties and kicks.
  const out =
    zone === 'anywhere'
      ? [...potting.slice(0, 9), ...clear.slice(0, 12 - Math.min(9, potting.length))]
      : [...potting, ...clear, ...rest];
  if (out.length === 0) out.push(...(rest.length ? rest.slice(0, 1) : [{ ...cue.pos }]));
  return out.slice(0, 12);
}

function generate(input: AiInput, sk: SkillProfile): Candidate[] {
  const rulesTable = input.ruleset.table;
  const simTable = input.simTable ?? rulesTable;
  const cands: Candidate[] = [];
  const cue = input.balls.find((b) => b.id === cueOf(input))!;
  const live = input.balls.filter((b) => b.state !== 'pocketed' && b.id !== cueOf(input));
  const targets = input.turn.targets.length ? input.turn.targets : live.map((b) => b.id);
  const targetBalls = live.filter((b) => targets.includes(b.id));

  // Safe breaks: games where the break is a safety (straight pool, one-pocket).
  if (input.turn.isBreak && SAFE_BREAK_GAMES.has(input.ruleset.id)) {
    const safe = safeBreaks(input, cue, live, rulesTable);
    if (safe.length) return safe;
  }

  // Breaks.
  if (input.turn.isBreak) {
    const apex = [...live].sort((a, b) => len(sub(a.pos, cue.pos)) - len(sub(b.pos, cue.pos)))[0]!;
    for (const dy of [0, 0.004, -0.004])
      for (const speed of [7.5, 8.5, 9]) {
        const aim = Math.atan2(apex.pos.y - cue.pos.y + dy, apex.pos.x - cue.pos.x);
        cands.push({
          shot: { ball: cueOf(input), aim, elevation: 0, tip: { a: 0, b: 0.05 }, speed },
          decl: {},
          label: 'break',
        });
      }
    return cands;
  }
  if (snookerBreakOff(input)) {
    // The break-off: a thin contact on a red at the back of the pack with side, so the cue ball
    // goes off the top cushion and a side cushion back to baulk. Through the pack the result swings
    // a lot with small changes: offer a range of the contacts that can work and let the simulation
    // (and the robustness re-runs) pick the one that brings the cue ball back most reliably.
    const reds = live.filter((b) => b.id.startsWith('red'));
    const d = theD(rulesTable)!;
    // A soft, thin contact (as a pro plays it): a few reds come off the pack, not the lot.
    for (const side of [1, -1])
      for (const [yf, sideSpin] of [
        [0.3, 0.2],
        [0.55, 0.5],
        [0.8, 0.5],
      ] as const) {
        const place = { x: d.centre.x - 0.01, y: -side * d.radius * yf };
        if (!canPlaceCueBall(rulesTable, input.balls, 'in-d', place)) continue;
        // The red at the end of the back row on this side, and the next ones in.
        // Down the outside of the pack on this side, a thin contact on the end red of one of the
        // back rows with running side: off the top cushion and the side cushion, back to baulk.
        // (Rows by distance up the table; the rack isn't perfectly square, so they're grouped.)
        const xs = [...new Set(reds.map((r) => r.pos.x))].sort((a, b) => b - a);
        const rows: BallState[][] = [];
        for (const x of xs) {
          const row = rows.find((r) => Math.abs(r[0]!.pos.x - x) < cue.radius);
          const these = reds.filter((r) => r.pos.x === x);
          if (row) row.push(...these);
          else rows.push(these);
        }
        const ends = rows
          .slice(0, 3)
          .map((row) => row.reduce((a, b) => (side * b.pos.y < side * a.pos.y ? b : a)));
        {
          const tip = { a: side * sideSpin, b: 0 };
          // The side squirts the cue ball off the line of aim: aim off by it, so the cue ball
          // leaves on the line to the contact.
          const squirt = applyStrike(
            { ...cloneBall(cue), pos: place },
            { ball: cue.id, aim: 0, elevation: 0, tip, speed: 3 },
          ).squirt;
          for (const red of ends) {
            const dist = len(sub(red.pos, place));
            const half = Math.asin(Math.min(1, (cue.radius + red.radius) / dist));
            const base = Math.atan2(red.pos.y - place.y, red.pos.x - place.x);
            for (const f of [0.85, 0.92, 0.97]) {
              // Not past a colour on the way: a whisker off and it's the colour first, a foul.
              // Checked on the line of aim and on the line it leaves on, either side of the squirt.
              const grazes = [base - side * f * half, base - side * f * half + squirt].some((aim) => {
                const dir = { x: Math.cos(aim), y: Math.sin(aim) };
                return live.some((b) => {
                  if (b.id.startsWith('red') || b.id === cue.id) return false;
                  // The colours beside it in the D are behind or alongside, not in the way.
                  const t = dot(sub(b.pos, place), dir);
                  if (t < 0.2 || t > dist) return false;
                  return (
                    len(sub(b.pos, { x: place.x + dir.x * t, y: place.y + dir.y * t })) <
                    cue.radius + b.radius + 0.012
                  );
                });
              });
              if (grazes) continue;
              for (const speed of [3.5, 4, 4.5, 5])
                cands.push({
                  shot: {
                    ball: cueOf(input),
                    aim: base - side * f * half + squirt,
                    elevation: 0,
                    tip,
                    speed,
                  },
                  decl: {},
                  place,
                  label: 'break off',
                });
            }
          }
        }
      }
    if (cands.length) return cands;
  }

  // Carom games (billiards): a sweep of contacts on each ball at a few paces and spins. The physics
  // and the rules then find the cannons, in-offs and pots.
  if (rulesTable.pockets.length === 0 || input.ruleset.id === 'english-billiards')
    return caromCandidates(input, sk, cue, live, rulesTable);

  // Pots (from where the cue ball lies, or from good positions when it can be placed).
  const lines: { target: BallState; pocket: string }[] = [];
  for (const t of targetBalls) for (const p of rulesTable.pockets) lines.push({ target: t, pocket: p.id });
  const spots = input.turn.ballInHand !== 'none' ? placements(input, rulesTable, lines) : [cue.pos];
  const tips =
    sk.level >= 3
      ? [
          { a: 0, b: 0 },
          { a: 0, b: 0.35 },
          { a: 0, b: -0.35 },
        ]
      : [
          { a: 0, b: 0 },
          { a: 0, b: 0.3 },
        ];
  const mult = sk.level >= 3 ? [1, 1.5, 2.2] : [1.2, 1.8];
  for (const spot of spots) {
    const cueHere = { ...cue, pos: spot };
    const balls = input.balls.map((b) => (b.id === cueOf(input) ? cueHere : b));
    for (const t of targetBalls)
      for (const p of rulesTable.pockets) {
        const l = potLine(rulesTable, balls, cueHere, t, p);
        if (!l) continue;
        const aim = Math.atan2(l.ghost.y - spot.y, l.ghost.x - spot.x);
        const base = potSpeed(simTable, l);
        const ease = potEase(l);
        const difficulty = shotDifficulty(rulesTable, cueHere, t, l);
        for (const [mi, m] of mult.entries())
          for (const [ti, tip] of tips.entries()) {
            cands.push({
              prior: (ease / difficulty) * (1 - 0.07 * (mi * tips.length + ti)),
              difficulty,
              shot: { ball: cueOf(input), aim, elevation: 0, tip, speed: clamp(base * m, MIN_CUE, MAX_CUE) },
              decl: declFor(input, t.id, p.id, false),
              ...(input.turn.ballInHand !== 'none' ? { place: spot } : {}),
              label: `pot the ${ballName(t.id)} in the ${describePocket(p.id)}`,
              plan: { pot: t.id, moves: [t.id] },
            });
          }
      }
  }

  // Plants: the cue ball sends a ball on into another ball, which drops.
  if (sk.level >= 2) {
    for (const spot of spots.slice(0, 2)) {
      const cueHere = { ...cue, pos: spot };
      const balls = input.balls.map((b) => (b.id === cueOf(input) ? cueHere : b));
      for (const a of targetBalls) {
        for (const b of live) {
          if (b === a || len(sub(b.pos, a.pos)) > 0.9) continue;
          for (const p of rulesTable.pockets) {
            // b into the pocket, struck by a.
            const second = potLine(rulesTable, balls, a, b, p, (60 * Math.PI) / 180);
            if (!second) continue;
            // a sent to the contact point on b, struck by the cue ball.
            const dirA = unit(sub(second.ghost, a.pos));
            const D = cue.radius + a.radius;
            const ghostA = { x: a.pos.x - dirA.x * D, y: a.pos.y - dirA.y * D };
            const toGhost = sub(ghostA, spot);
            const d1 = len(toGhost);
            if (d1 < 1e-3) continue;
            const cut1 = Math.acos(clamp((toGhost.x * dirA.x + toGhost.y * dirA.y) / d1, -1, 1));
            if (cut1 > (60 * Math.PI) / 180) continue;
            if (!pathClear(balls, spot, ghostA, cue.radius, [cue.id, a.id])) continue;
            const speed =
              potSpeed(simTable, { ...second, d1: d1 + second.d1, cut: Math.min(1.3, cut1 + second.cut) }) *
              1.25;
            const aim = Math.atan2(ghostA.y - spot.y, ghostA.x - spot.x);
            for (const m of [1, 1.4]) {
              cands.push({
                prior: 0.3 * potEase(second) * Math.cos(cut1) ** 2,
                shot: {
                  ball: cueOf(input),
                  aim,
                  elevation: 0,
                  tip: { a: 0, b: 0 },
                  speed: clamp(speed * m, MIN_CUE, MAX_CUE),
                },
                decl: declFor(input, b.id, p.id, false),
                ...(input.turn.ballInHand !== 'none' ? { place: spot } : {}),
                label: `plant the ${ballName(a.id)} into the ${ballName(b.id)} (${describePocket(p.id)})`,
                plan: { pot: b.id, moves: [a.id, b.id] },
              });
            }
          }
        }
      }
    }
  }

  // Kicks: when no ball on can be reached in a straight line, go off a cushion (one-rail escapes).
  const hlR = rulesTable.playfield.length / 2 - cue.radius;
  const hwR = rulesTable.playfield.width / 2 - cue.radius;
  for (const spot of spots.slice(0, 1)) {
    // Snookered (no ball on can be hit full on both edges): a straight shot past the ball in the
    // way is a gamble, so look properly at going off a cushion.
    const ballsHere = input.balls.map((b) => (b.id === cueOf(input) ? { ...b, pos: spot } : b));
    const reachable = !isSnookered(
      ballsHere,
      cueOf(input),
      targetBalls.map((t) => t.id),
    );
    if (reachable && sk.level < 4) continue;
    // The cushion does not reflect like a mirror (pace, spin and friction bend the angle), so try a
    // fan of aims around each mirror line and let the simulation find the ones that work (the best
    // are then refined: over a couple of metres a degree is more than a ball's width).
    const near = [...targetBalls].sort((a, b) => len(sub(a.pos, spot)) - len(sub(b.pos, spot))).slice(0, 3);
    const fan = reachable ? [0] : Array.from({ length: 13 }, (_, k) => k - 6);
    const kickSpeeds = [1.8, 2.8];
    for (const t of near) {
      const mirrors: Vec2[] = [
        { x: 2 * hlR - t.pos.x, y: t.pos.y },
        { x: -2 * hlR - t.pos.x, y: t.pos.y },
        { x: t.pos.x, y: 2 * hwR - t.pos.y },
        { x: t.pos.x, y: -2 * hwR - t.pos.y },
      ];
      for (const m of mirrors) {
        const base = Math.atan2(m.y - spot.y, m.x - spot.x);
        for (const deg of fan) {
          for (const speed of kickSpeeds) {
            cands.push({
              shot: {
                ball: cueOf(input),
                aim: base + (deg * Math.PI) / 180,
                elevation: 0,
                tip: { a: 0, b: 0 },
                speed,
              },
              decl: declFor(input, t.id, null, true),
              ...(input.turn.ballInHand !== 'none' ? { place: spot } : {}),
              label: `kick off the cushion at the ${ballName(t.id)}`,
              plan: SAFE_PLAN,
            });
          }
        }
      }
    }
  }

  // Ball in hand with the ball on tied up in a cluster: hit a free contact point on it, at a pace that
  // gets something to a cushion.
  for (const c of contactSpots(input, rulesTable))
    for (const speed of [1.6, 2.6, 3.8])
      cands.push({
        shot: { ball: cueOf(input), aim: c.aim, elevation: 0, tip: { a: 0, b: 0 }, speed },
        decl: declFor(input, c.target.id, null, true),
        place: c.place,
        label: `play safe off the ${ballName(c.target.id)}`,
        plan: SAFE_PLAN,
      });

  // Safeties: soft contacts across the ball on (and any shot that hits it, as a fallback).
  const nearest = [...targetBalls]
    .sort((a, b) => len(sub(a.pos, cue.pos)) - len(sub(b.pos, cue.pos)))
    .slice(0, 4);
  // Needing snookers, the shot is a gentle touch that rolls the cue ball behind another ball: a finer
  // spread of contacts, mostly soft.
  const laying = needsSnookers(input);
  const fractions = laying
    ? [-0.95, -0.85, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.85, 0.95]
    : sk.safeties
      ? [-0.85, -0.5, 0, 0.5, 0.85]
      : [0];
  const speeds = laying ? [0.75, 1, 1.3, 1.7, 2.3, 3.2] : sk.safeties ? [1.2, 2, 3.2] : [1.6, 3];
  for (const spot of spots.slice(0, 3))
    for (const t of nearest) {
      const dist = len(sub(t.pos, spot));
      const half = Math.asin(Math.min(1, (cue.radius + t.radius) / Math.max(dist, cue.radius + t.radius)));
      const base = Math.atan2(t.pos.y - spot.y, t.pos.x - spot.x);
      for (const f of fractions)
        for (const speed of speeds) {
          cands.push({
            shot: { ball: cueOf(input), aim: base + f * half, elevation: 0, tip: { a: 0, b: 0 }, speed },
            decl: declFor(input, t.id, null, true),
            ...(input.turn.ballInHand !== 'none' ? { place: spot } : {}),
            label: `play safe off the ${ballName(t.id)}`,
            plan: SAFE_PLAN,
          });
        }
    }
  return cands;
}

/** Games whose opening break is a safety: the breaker only has to drive balls to a cushion. */
const SAFE_BREAK_GAMES = new Set(['straight-pool', 'one-pocket']);

/**
 * The safe break: from behind the head string, clip a ball at the corner of the rack (the end of
 * the back row, or the second ball down the side) thinly, so two balls go to a cushion and the cue
 * ball comes off the foot rail and side rail back up the table. The simulation finds which work.
 */
function safeBreaks(input: AiInput, cue: BallState, live: BallState[], table: TableSpec): Candidate[] {
  const cands: Candidate[] = [];
  const hw = table.playfield.width / 2;
  const head = headStringX(table);
  const byX = [...live].sort((a, b) => b.pos.x - a.pos.x);
  const apex = byX[byX.length - 1];
  if (!apex) return cands;
  for (const side of [1, -1]) {
    // The end ball of the back row on this side, and the second ball down this side of the rack.
    const back = byX.slice(0, 5).sort((a, b) => side * (b.pos.y - a.pos.y))[0]!;
    const second = [...live]
      .filter((b) => side * (b.pos.y - apex.pos.y) > 0.01)
      .sort((a, b) => a.pos.x - b.pos.x)[0];
    for (const yf of [0.35, 0.65]) {
      const place = { x: head - 0.03, y: side * yf * hw };
      if (!canPlaceCueBall(table, input.balls, 'behind-head-string', place)) continue;
      for (const t of [back, second]) {
        if (!t) continue;
        const dist = len(sub(t.pos, place));
        const half = Math.asin(Math.min(1, (cue.radius + t.radius) / dist));
        const base = Math.atan2(t.pos.y - place.y, t.pos.x - place.x);
        for (const f of [0.65, 0.8, 0.92])
          for (const speed of [3.2, 4.2, 5.4])
            for (const a of [0, side * 0.3])
              cands.push({
                // Cut on the outside of the ball, so the cue ball runs on round the table.
                shot: { ball: cue.id, aim: base + side * f * half, elevation: 0, tip: { a, b: 0.1 }, speed },
                decl: declFor(input, t.id, null, true),
                place,
                label: 'break off',
              });
      }
    }
  }
  return cands;
}

function caromCandidates(
  input: AiInput,
  sk: SkillProfile,
  cue: BallState,
  live: BallState[],
  rulesTable: TableSpec,
): Candidate[] {
  const cands: Candidate[] = [];
  const id = cueOf(input);
  let spots: Vec2[] = [cue.pos];
  if (input.turn.ballInHand !== 'none') {
    const d = theD(rulesTable);
    spots = d
      ? [-0.8, -0.4, 0, 0.4, 0.8].map((f) => ({ x: d.centre.x - 0.01, y: f * d.radius }))
      : [{ x: -rulesTable.playfield.length / 4, y: 0 }];
    spots = spots.filter((p) => canPlaceCueBall(rulesTable, input.balls, input.turn.ballInHand, p, id));
  }
  const fractions =
    sk.level >= 3 ? [-0.75, -0.5, -0.3, -0.12, 0, 0.12, 0.3, 0.5, 0.75] : [-0.6, -0.3, 0, 0.3, 0.6];
  const tips =
    sk.level >= 3
      ? [
          { a: 0, b: 0 },
          { a: 0, b: 0.35 },
          { a: 0, b: -0.35 },
        ]
      : [{ a: 0, b: 0 }];
  const speeds = [1.6, 2.6, 4];
  for (const place of spots) {
    for (const t of live) {
      const dist = len(sub(t.pos, place));
      if (dist < 1e-6) continue;
      const half = Math.asin(Math.min(1, (cue.radius + t.radius) / dist));
      const base = Math.atan2(t.pos.y - place.y, t.pos.x - place.x);
      for (const f of fractions)
        for (const tip of tips)
          for (const speed of speeds)
            cands.push({
              shot: { ball: id, aim: base + f * half, elevation: 0, tip, speed },
              decl: {},
              ...(input.turn.ballInHand !== 'none' ? { place } : {}),
              label: `play off the ${t.id}`,
            });
    }
  }
  return cands;
}

/** Scores a judged outcome from the AI's point of view. */
function score(
  input: AiInput,
  sk: SkillProfile,
  j: Judgement<unknown>,
  beforePoints: number[] | undefined,
): number {
  const me = input.me;
  if (j.frame) return j.frame.winner === me ? 10000 : -10000;
  if (j.rerack) return -50;
  let s = 0;
  if (j.points && beforePoints) {
    const gain = j.points[me]! - beforePoints[me]! - (j.points[1 - me]! - beforePoints[1 - me]!);
    s += gain * 40;
  }
  if (j.fouls.length) s -= 300;
  // Needing snookers, a shot that leaves it needing even more (a low colour after a red) is a step back.
  if (needsSnookers(input)) {
    const was = snookerSituation(input.state as SnookerState, input.balls, me).snookersNeeded;
    const now = snookerSituation(j.state as SnookerState, j.balls, me).snookersNeeded;
    if (now > was) s -= 400 * Math.min(3, now - was);
  }
  const rulesTable = input.ruleset.table;
  const myTurn = j.turn.player === me && !j.turn.decision;
  if (myTurn) {
    // Keeping the table dominates; position is worth less than the pot itself, so a stronger player
    // still prefers a pot it will make over a riskier one with better position. Position looks two
    // balls ahead: the next pot, and where playing it can send the cue ball for the one after.
    const cueId = j.turn.cueBall ?? 'cue';
    const pv =
      j.turn.ballInHand !== 'none'
        ? { first: 0.7, second: 0.5, alt: 0.4 }
        : positionValue(rulesTable, j.balls, j.turn.targets, cueId, nextOn(j.balls, j.turn.targets, cueId));
    const value = pv.first * (0.55 + 0.45 * Math.min(1, pv.second / 0.45)) + 0.15 * pv.alt;
    s += 1000 + 300 * sk.position * value + 30 * j.potted.length;
    // At the table with nothing to pot is little better than handing it over.
    if (pv.first < 0.03) s -= 90 * sk.position;
  } else {
    const ease =
      j.turn.ballInHand !== 'none' ? 0.75 : bestPotEase(rulesTable, j.balls, j.turn.targets, j.turn.cueBall);
    const attack = Math.max(-1, Math.min(1, input.attack ?? 0));
    s -= (sk.safeties ? 300 : 120) * (sk.safetyCare ?? 1) * ease * (1 - 0.6 * attack);
    // Needing snookers, the frame can only be won from the opponent's fouls: lay them.
    if (needsSnookers(input) && !j.fouls.length && j.turn.ballInHand === 'none' && !j.turn.decision) {
      const cueBall = j.turn.cueBall ?? 'cue';
      // Scored by how much of the ball on is hidden, not just whether it is: a snooker that hides
      // most of the ball scores well even with the cue ball a little off, so the search prefers the
      // ones that still work when mis-hit. A full snooker is the one that brings the foul.
      const h = hiddenFraction(j.balls, cueBall, j.turn.targets);
      s += (sk.safeties ? 850 : 350) * h;
    }
  }
  return s;
}

/**
 * The balls on once `potted` has gone, for looking two balls ahead: the other balls on (any-ball
 * games and groups), the next lowest number (rotation), or null when the rules decide in a way this
 * can't see (snooker's reds and colours).
 */
function nextOn(
  balls: readonly BallState[],
  targets: readonly string[],
  cueId: string,
): (potted: string) => readonly string[] | null {
  return (potted) => {
    if (targets.length !== 1) {
      const rest = ballsOn(balls, targets, cueId).filter((id) => id !== potted);
      return rest.every((id) => /^red\d+$/.test(id)) && targets.length > 1 ? null : rest;
    }
    if (!/^\d+$/.test(potted)) return null;
    const left = balls
      .filter((b) => b.state !== 'pocketed' && /^\d+$/.test(b.id) && b.id !== potted)
      .map((b) => Number(b.id))
      .sort((a, b) => a - b);
    return left.length ? [String(left[0])] : null;
  };
}

/**
 * How much of the balls on is hidden from the cue ball, 0 (a clear sight of a ball on) to 1 (no
 * part of any to be hit in a straight line): for the most visible ball on, the share of nine lines
 * across it, edge to edge, that a ball not on blocks.
 */
export function hiddenFraction(
  balls: readonly BallState[],
  cueId: string,
  targets: readonly string[],
): number {
  const cue = balls.find((b) => b.id === cueId && b.state !== 'pocketed');
  if (!cue) return 0;
  let best = 1;
  for (const id of targets) {
    const t = balls.find((b) => b.id === id && b.state !== 'pocketed');
    if (!t) continue;
    const d = len(sub(t.pos, cue.pos));
    const D = cue.radius + t.radius;
    if (d <= D + 1e-6) return 0;
    const theta = Math.atan2(t.pos.y - cue.pos.y, t.pos.x - cue.pos.x);
    const half = Math.asin(D / d);
    let blocked = 0;
    for (let k = 0; k < 9; k++) {
      const a = theta + half * (-1 + k / 4);
      // The cue ball's centre where it would meet the ball on along this line.
      const along = Math.cos(a - theta) * d - Math.sqrt(Math.max(0, D * D - (Math.sin(a - theta) * d) ** 2));
      const end = { x: cue.pos.x + Math.cos(a) * along, y: cue.pos.y + Math.sin(a) * along };
      if (!pathClear(balls, cue.pos, end, cue.radius, [cue.id, t.id, ...targets])) blocked++;
    }
    best = Math.min(best, blocked / 9);
    if (best === 0) return 0;
  }
  return best;
}

/** A snooker player who can't win on the points left: they need the opponent to foul. */
function needsSnookers(input: AiInput): boolean {
  if (!isSnooker(input.ruleset as Ruleset<unknown, unknown>)) return false;
  const state = input.state as SnookerState;
  if (!state?.scores) return false;
  return snookerSituation(state, input.balls, input.me).snookersNeeded > 0;
}

/** Whether two shots from the same position are essentially the same stroke. */
function sameStroke(a: ShotInput, b: ShotInput): boolean {
  let d = Math.abs(a.aim - b.aim) % (2 * Math.PI);
  if (d > Math.PI) d = 2 * Math.PI - d;
  if (d > (0.8 * Math.PI) / 180) return false;
  const r = a.speed / b.speed;
  return r > 0.7 && r < 1.45;
}

function evaluate(input: AiInput, c: Candidate, sk: SkillProfile, rng: Rng | null): number {
  const simTable = input.simTable ?? input.ruleset.table;
  const before = input.balls.map(cloneBall);
  if (c.place) {
    const cue = before.find((b) => b.id === cueOf(input))!;
    cue.pos = { ...c.place };
    cue.state = 'stationary';
    delete cue.pocket;
  }
  const aimed = rng ? withErrors(c.shot, sk, rng, c.difficulty) : c.shot;
  // The cue rides up over a cushion or ball in the way, as it will in the game.
  const shot = { ...aimed, elevation: cueClearElevation(simTable, before, aimed) };
  const result = simulate(simTable, before, shot, { sampleRate: 0, maxTime: 40, dt: SEARCH_DT });
  let j: Judgement<unknown>;
  try {
    j = input.ruleset.judge(input.state, c.decl, before, result, input.options);
  } catch {
    return -1e5;
  }
  const beforePoints = (input.state as { scores?: number[] }).scores;
  // Hitting a pot hard makes every error bigger and balls rattle in the jaws; good players avoid it.
  // (Breaks, plants and kicks need the pace.)
  const force = c.label.startsWith('pot') ? Math.max(0, c.shot.speed - 3.5) * 70 : 0;
  // A safe break-off sends the cue ball back to the baulk (head) cushion, as far from the pack as it
  // will go.
  const breakLeave =
    c.label === 'break off'
      ? leaveDistance(input.ruleset.table, j.balls, cueOf(input)) + packOpened(before, j.balls)
      : 0;
  // A thin cut or a ball cut down the rail is a riskier pot than its simulation shows: given the
  // choice, a player takes the straightforward one, and the better the player the more they mind
  // (their position play is what tempts them into the hard pot in the first place).
  const risk = Math.max(0, (c.difficulty ?? 1) - 1) * 260 * (1 + 0.25 * sk.position);
  return (
    score(input, sk, j, beforePoints) - force - risk - breakLeave - (c.plan ? luck(c.plan, before, j) : 0)
  );
}

/** Safeties and kicks: nothing is meant to drop, and the balls may go where they go. */
const SAFE_PLAN = { pot: '', moves: null } as const;

/**
 * Penalty for a pot or plant that only works by luck. The search's error-free shot into a pack
 * drops something somewhere often enough, but a ball that wasn't the one aimed at is a fluke: no
 * player plans for it, and with the smallest error it is a miss with the pack spread for the
 * opponent. Knocking a few balls about is part of a pot (a cannon into the reds); scattering the
 * pack is not.
 */
function luck(plan: Plan, before: readonly BallState[], j: Judgement<unknown>): number {
  let s = 0;
  // Scored as roughly what it would be without the ball dropping: the table handed over.
  if (j.potted.length && !j.potted.includes(plan.pot)) s += 1150;
  if (!plan.moves) return s;
  let moved = 0;
  for (const b of j.balls) {
    if (plan.moves.includes(b.id) || b.id === 'cue' || b.id === j.turn.cueBall) continue;
    const o = before.find((x) => x.id === b.id);
    if (!o || o.state === 'pocketed') continue;
    if (b.state === 'pocketed' || Math.hypot(b.pos.x - o.pos.x, b.pos.y - o.pos.y) > 0.05) moved++;
  }
  return s + 45 * Math.max(0, moved - 3);
}

/**
 * The best few cushion escapes are retried with finer aims and other paces, so the one played hits
 * the ball on with room to spare rather than just catching it.
 */
function refineKicks(input: AiInput, sk: SkillProfile, scored: { c: Candidate; s: number }[]): void {
  const kicks = scored.filter((e) => e.c.label.startsWith('kick')).slice(0, 3);
  for (const k of kicks) {
    for (const [dAim, pace] of [
      [-0.5, 1],
      [-0.25, 1],
      [0.25, 1],
      [0.5, 1],
      [0, 0.8],
      [0, 1.25],
    ] as const) {
      const c: Candidate = {
        ...k.c,
        shot: {
          ...k.c.shot,
          aim: k.c.shot.aim + (dAim * Math.PI) / 180,
          speed: clamp(k.c.shot.speed * pace, MIN_CUE, MAX_CUE),
        },
      };
      scored.push({ c, s: evaluate(input, c, sk, null) });
    }
  }
  scored.sort((a, b) => b.s - a.s);
}

/**
 * Penalty for a break-off that opens the reds: a couple come away from a good one, so beyond that
 * each red knocked out of the pack counts, and a red potted is a fluke, not a plan (the pack it
 * leaves open is the opponent's).
 */
function packOpened(before: readonly BallState[], after: readonly BallState[]): number {
  let moved = 0;
  let dist = 0;
  for (const b of after) {
    if (!b.id.startsWith('red')) continue;
    const o = before.find((x) => x.id === b.id);
    if (!o) continue;
    const d = b.state === 'pocketed' ? 1 : Math.hypot(b.pos.x - o.pos.x, b.pos.y - o.pos.y);
    if (d > 0.05) moved++;
    dist += d;
  }
  return 120 * Math.max(0, moved - 2) + 60 * Math.max(0, dist - 1);
}

/** Penalty for a break-off's cue ball left up the table: 0 on the baulk cushion, 1200 at the far end. */
function leaveDistance(table: TableSpec, balls: readonly BallState[], cueId: string): number {
  const cue = balls.find((b) => b.id === cueId);
  if (!cue || cue.state === 'pocketed') return 0;
  const hl = table.playfield.length / 2;
  return 1200 * clamp((cue.pos.x + hl - cue.radius) / (2 * hl), 0, 1);
}

/** A normal error cut off at 2.2 standard deviations: players miss, but rarely wildly. */
const error = (rng: Rng): number => clamp(rng.gaussian(), -2.2, 2.2);

/**
 * Applies a player's errors to a shot. `difficulty` scales the aim and pace errors (see
 * shotDifficulty): a routine pot goes in more often than the average, a thin cut less.
 */
export function withErrors(shot: ShotInput, sk: SkillProfile, rng: Rng, difficulty = 1): ShotInput {
  const a = shot.tip.a + error(rng) * sk.tipSigma;
  const b = shot.tip.b + error(rng) * sk.tipSigma;
  const l = Math.hypot(a, b);
  const k = l > 0.5 ? 0.5 / l : 1;
  return {
    ...shot,
    aim: shot.aim + (error(rng) * sk.aimSigma * difficulty * Math.PI) / 180,
    speed: clamp(shot.speed * (1 + error(rng) * sk.powerSigma * Math.sqrt(difficulty)), 0.2, MAX_CUE),
    tip: { a: a * k, b: b * k },
  };
}

/**
 * Second stage of the search: the best few pots are retried with a range of follow and draw at two
 * paces, and (Semi-pro and up) the best of those with side, so the cue ball is sent where the next
 * shot is easiest. Results are merged into `scored`, best first.
 */
function refineSpin(
  input: AiInput,
  sk: SkillProfile,
  scored: { c: Candidate; s: number }[],
  outOfTime: () => boolean,
): void {
  const seen = new Set<string>();
  const bases: Candidate[] = [];
  for (const e of scored) {
    if (!e.c.label.startsWith('pot') || seen.has(e.c.label)) continue;
    seen.add(e.c.label);
    bases.push(e.c);
    if (bases.length >= (sk.level >= 4 ? 4 : 3)) break;
  }
  const add = (c: Candidate) => {
    scored.push({ c, s: evaluate(input, c, sk, null) });
  };
  const variant = (c: Candidate, tip: { a: number; b: number }, pace: number): Candidate => ({
    ...c,
    shot: { ...c.shot, tip, speed: clamp(c.shot.speed * pace, MIN_CUE, MAX_CUE) },
  });
  for (const base of bases) {
    for (const b of [-0.45, -0.25, 0.1, 0.25, 0.42]) {
      for (const pace of [0.8, 1.05, 1.35]) {
        if (outOfTime()) break;
        add(variant(base, { a: 0, b }, pace));
      }
    }
  }
  scored.sort((x, y) => y.s - x.s);
  const best = scored[0];
  if (sk.level >= 4 && best && best.c.label.startsWith('pot')) {
    for (const a of [-0.35, -0.2, 0.2, 0.35]) {
      if (outOfTime()) break;
      const b = best.c.shot.tip.b;
      const l = Math.hypot(a, b);
      const k = l > 0.5 ? 0.5 / l : 1;
      add(variant(best.c, { a: a * k, b: b * k }, 1));
    }
    scored.sort((x, y) => y.s - x.s);
  }
}

/**
 * The order candidates are simulated in, as the budget may run out before all of them are. From
 * Club level up, the likeliest pots first (each pot's plainest version before its spin and pace
 * variants), with every fourth slot kept for the best of the rest (safeties, kicks, plants) so
 * there's always a fallback. Below that, a stable but mixed order: weaker players don't see the
 * best shot first.
 */
function searchOrder(cands: Candidate[], sk: SkillProfile): number[] {
  const idx = cands.map((_, i) => i);
  const mixed = idx.sort((a, b) => ((a * 7919) % cands.length) - ((b * 7919) % cands.length));
  if (sk.level < 2.5) return mixed;
  const rank = (list: number[]) => [...list].sort((a, b) => (cands[b]!.prior ?? 0) - (cands[a]!.prior ?? 0));
  const pots = rank(mixed.filter((i) => cands[i]!.label.startsWith('pot')));
  const rest = rank(mixed.filter((i) => !cands[i]!.label.startsWith('pot')));
  const out: number[] = [];
  while (pots.length || rest.length) {
    for (let k = 0; k < 3 && pots.length; k++) out.push(pots.shift()!);
    if (rest.length) out.push(rest.shift()!);
  }
  return out;
}

/** Picks and returns the shot to play, with the player's errors already applied. */
export function chooseShot(input: AiInput): AiShot {
  const choices = input.turn.cueBallChoices ?? [];
  if (choices.length < 2 || input.turn.ballInHand !== 'none') return chooseShotWith(input);
  // Any ball may be the cue ball (Free pyramid): think properly about the few that look best.
  const table = input.ruleset.table;
  const up = input.balls.filter((b) => b.state !== 'pocketed').map((b) => b.id);
  const ranked = choices
    .map((id) => ({
      id,
      ease: bestPotEase(
        table,
        input.balls,
        up.filter((x) => x !== id),
        id,
      ),
    }))
    .sort((a, b) => b.ease - a.ease);
  const picks = ranked.slice(0, 3).map((r) => r.id);
  const budget = (input.budgetMs ?? 1500) / picks.length;
  let best: AiShot | null = null;
  // Every cue ball's search counts towards the shots considered, not just the winner's.
  let considered = 0;
  for (const [k, id] of picks.entries()) {
    const shot = chooseShotWith({
      ...input,
      seed: input.seed + k,
      budgetMs: budget,
      turn: { ...input.turn, cueBall: id },
    });
    considered += shot.considered;
    if (!best || shot.score > best.score) best = shot;
  }
  return { ...best!, considered };
}

/** The same break on another rack: the balls as racked some other time, the cue ball where it is. */
function practiceRack(input: AiInput): AiInput {
  const other = input.ruleset.newFrame(input.options, new Rng(input.seed ^ 0x5bd1e995), input.me).balls;
  const cue = input.balls.find((b) => b.id === cueOf(input))!;
  return { ...input, balls: other.map((b) => (b.id === cue.id ? cloneBall(cue) : b)) };
}

function chooseShotWith(input: AiInput): AiShot {
  const failed = input.failed ?? [];
  // After failing from here, the player takes more care: tighter errors with each attempt.
  const care = Math.max(0.45, 0.75 ** failed.length);
  const base = skillWith(input.level, input.traits, input.pressure);
  const sk: SkillProfile = {
    ...base,
    aimSigma: base.aimSigma * care,
    powerSigma: base.powerSigma * care,
    tipSigma: base.tipSigma * care,
    // and never picks a lesser shot on purpose.
    sloppiness: failed.length ? 0 : base.sloppiness,
  };
  const rng = new Rng(input.seed);
  const now = input.now ?? (() => Date.now());
  const start = now();
  const budget = input.budgetMs ?? 1500;
  const cands = generate(input, sk);
  // A break is chosen from practice, not by trying it out on the rack in front of the player: every
  // rack settles a little differently, and nobody can see from the gaps which ball will drop.
  const trial = cands.length > 0 && cands.every((c) => c.label === 'break') ? practiceRack(input) : input;

  const order = searchOrder(cands, sk);
  const scored: { c: Candidate; s: number }[] = [];
  for (const i of order) {
    scored.push({ c: cands[i]!, s: evaluate(trial, cands[i]!, sk, null) });
    if (now() - start > budget * 0.75 && scored.length >= 8) break;
  }
  scored.sort((a, b) => b.s - a.s);
  const cueBall = input.balls.find((b) => b.id === cueOf(input));
  const snookered =
    !!cueBall &&
    input.turn.ballInHand === 'none' &&
    input.turn.targets.length > 0 &&
    isSnookered(input.balls, cueOf(input), input.turn.targets);
  if (snookered) refineKicks(input, sk, scored);
  if (sk.level >= 3) refineSpin(input, sk, scored, () => now() - start > budget * 0.85);
  // Robustness: re-run the best few with errors and average. Snookered, every player looks at how
  // reliably each escape hits the ball on before choosing one.
  // Laying a snooker, too: a snooker that only works when hit perfectly is no snooker.
  const careful = snookered || needsSnookers(input);
  const reruns = careful ? Math.max(sk.robustness, 4) : sk.robustness;
  if (reruns > 0) {
    // Tested with at least a Semi-pro's errors: the best players' own are too small to tell a pot
    // with room to spare from one that only drops if hit perfectly.
    const test: SkillProfile = {
      ...sk,
      aimSigma: Math.max(sk.aimSigma, 0.2),
      powerSigma: Math.max(sk.powerSigma, 0.05),
      tipSigma: Math.max(sk.tipSigma, 0.02),
    };
    const n = careful ? 10 : sk.level >= 4 ? 8 : 5;
    const tested = new Set<{ c: Candidate; s: number }>();
    const late = () => now() - start > budget * (careful ? 1.6 : 1);
    const retest = (entry: { c: Candidate; s: number }) => {
      let sum = entry.s;
      for (let k = 0; k < reruns; k++) sum += evaluate(trial, entry.c, test, rng);
      entry.s = sum / (reruns + 1);
      tested.add(entry);
    };
    for (const entry of scored.slice(0, n)) {
      retest(entry);
      if (late()) break;
    }
    // When the best few all turn out fragile, the next best (often a near copy of them) would win on
    // its error-free score alone: keep testing until the best shot is one that has been tested, and
    // never let an untested one outrank it.
    for (let k = 0; k < 3 * n && !late(); k++) {
      scored.sort((a, b) => b.s - a.s);
      if (tested.has(scored[0]!)) break;
      retest(scored[0]!);
    }
    const bestTested = Math.max(...[...tested].map((e) => e.s));
    for (const e of scored) if (!tested.has(e) && e.s > bestTested) e.s = bestTested - 1;
  }
  // What it already tried from here and missed with is not tried again.
  if (failed.length) for (const e of scored) if (failed.some((f) => sameStroke(e.c.shot, f))) e.s -= 800;
  scored.sort((a, b) => b.s - a.s);
  let pick = scored[0];
  if (pick && rng.next() < sk.sloppiness) {
    // A weaker player sometimes picks a lesser shot, but not one it can see is a foul.
    const best = pick.s;
    const alternatives = scored.slice(1, 5).filter((e) => e.s > -250 && e.s >= best - 400);
    if (alternatives.length) pick = alternatives[rng.int(alternatives.length)];
  }
  if (!pick) {
    const cue = input.balls.find((b) => b.id === cueOf(input))!;
    const fallback: ShotInput = {
      ball: cueOf(input),
      aim: Math.atan2(-cue.pos.y, -cue.pos.x),
      elevation: 0,
      tip: { a: 0, b: 0 },
      speed: 2,
    };
    return {
      shot: fallback,
      intended: fallback,
      decl: {},
      label: 'no shot found',
      score: -1e5,
      considered: 0,
    };
  }
  return {
    shot: input.perfect ? pick.c.shot : withErrors(pick.c.shot, sk, rng, pick.c.difficulty),
    intended: pick.c.shot,
    decl: pick.c.decl,
    ...(pick.c.place ? { place: pick.c.place } : {}),
    // A "safety" that keeps the table (it pots something on the way) is really an attacking shot.
    label:
      pick.s > 900 && pick.c.label.startsWith('play safe off')
        ? `${pick.c.label.replace('play safe off', 'play off')} to pot a ball`
        : pick.c.label,
    score: pick.s,
    considered: scored.length,
  };
}

/** Answers a decision offered to the AI (push out reply, after a foul, choosing a colour…). */
export function chooseDecision(input: AiInput): string {
  const d = input.turn.decision;
  if (!d) return '';
  const ids = d.choices.map((c) => c.id);
  const ease = bestPotEase(input.ruleset.table, input.balls, input.turn.targets, cueOf(input));
  if (ids.includes('red') && ids.includes('yellow')) {
    // Choose the colour with fewer balls left to pot.
    // ('red' is also the solids 1–7 and 'yellow' the stripes 9–15 in Chinese 8-ball.)
    const inGroup = (id: string, g: 'r' | 'y') => {
      const n = Number(id);
      return id.startsWith(g) || (g === 'r' ? n >= 1 && n <= 7 : n >= 9 && n <= 15);
    };
    const left = (g: 'r' | 'y') =>
      input.balls.filter((b) => b.state !== 'pocketed' && inGroup(b.id, g)).length;
    return left('r') <= left('y') ? 'red' : 'yellow';
  }
  if (ids.includes('break')) return 'break';
  if (ids.includes('again')) {
    // Snooker, after the opponent's foul: play on if there is a chance, otherwise make them play again
    // (or replace the balls after a miss).
    if (input.turn.freeBall || ease > 0.2) return 'play';
    return ids.includes('replace') ? 'replace' : 'again';
  }
  if (ids.includes('play') && ids.includes('pass')) return ease > 0.2 ? 'play' : 'pass';
  return ids[0]!;
}
