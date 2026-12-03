import { GAMES } from './games';
import { POINTS_GAMES, type MatchConfig } from './match';
import { ballAt, type MatchRecord, type RackRecord, type ShotRecord } from './record';

/**
 * Player statistics, worked out from saved match records (nothing is counted separately, so a
 * change of definition here applies to every match already played).
 *
 * Definitions:
 * - A pot attempt is any shot except a break-off, a push out and a declared safety. It succeeds
 *   when it pots a ball without a foul.
 * - A long pot is an attempt where the first ball hit started at least half the table's length
 *   from the cue ball. It succeeds when that ball goes in without a foul.
 * - A safety is a legal shot that pots nothing (declared or not, so it includes some missed
 *   pots). It succeeds when the opponent's next shot pots nothing or fouls.
 * - A break (a run, in American pool) is the points (snooker) or legal pots (pool) in one visit.
 *   A century is 100+.
 * - A run-out is a visit that wins the rack after the opponent had been at the table, with nothing
 *   potted since the break-off: every ball left after the break cleared in one visit. Winning
 *   from a few balls is just finishing the rack. A break-and-run is a rack the breaker wins
 *   without the opponent taking a shot.
 */
export interface PlayerStats {
  matches: number;
  matchesWon: number;
  racks: number;
  racksWon: number;
  shots: number;
  potAttempts: number;
  pots: number;
  longAttempts: number;
  longPots: number;
  safeties: number;
  safetiesWon: number;
  fouls: number;
  highestBreak: number;
  centuries: number;
  runOuts: number;
  breakAndRuns: number;
}

export const emptyStats = (): PlayerStats => ({
  matches: 0,
  matchesWon: 0,
  racks: 0,
  racksWon: 0,
  shots: 0,
  potAttempts: 0,
  pots: 0,
  longAttempts: 0,
  longPots: 0,
  safeties: 0,
  safetiesWon: 0,
  fouls: 0,
  highestBreak: 0,
  centuries: 0,
  runOuts: 0,
  breakAndRuns: 0,
});

/** Playfield length of the table a game is played on, for the long-pot test. */
const tableLength = (game: MatchConfig['game']): number =>
  (GAMES.find((g) => g.id === game) ?? GAMES[0]!).table.playfield.length;

const legal = (s: ShotRecord) => s.fouls.length === 0;
const isAttempt = (s: ShotRecord) => !s.isBreak && !s.decl.pushOut && !s.decl.safety;

/**
 * Whether `seat` won the rack with a run-out: they came to the table after the opponent and
 * cleared every ball left after the break-off, nothing having been potted since it.
 */
export function isRunOut(rack: RackRecord, seat: number): boolean {
  const shots = rack.shots;
  if (rack.winner !== seat || !shots[0]?.isBreak) return false;
  // The winner's last visit starts after the opponent's last shot.
  const start = shots.map((s) => s.player).lastIndexOf(1 - seat) + 1;
  // Never at the table (a break-and-run), or the opponent's own shot ended it.
  if (start === 0 || start >= shots.length) return false;
  if (shots.slice(1, start).some((s) => s.potted.length)) return false;
  // And it cleared them: an early combo on the 9 wins the rack without running anything out. At
  // least half the object balls (in eight-ball the other group stays on), or three if unknown.
  const visit = shots.slice(start);
  const pots = visit.reduce((n, s) => n + (s.fouls.length ? 0 : s.potted.length), 0);
  const cues = new Set(shots.map((s) => s.shot?.ball ?? 'cue'));
  const on = objectsOn(visit[0]!, cues);
  return on ? pots * 2 >= on : pots >= 3;
}

/**
 * Visits to the table: consecutive shots by one player. In pool a shot that pots nothing ends the
 * visit even when the same player plays next (a push out or an uncalled pot passed back), so a
 * pass back starts a new run rather than adding to the old one.
 */
function visits(rack: RackRecord, game?: MatchConfig['game']): ShotRecord[][] {
  const pool = game !== undefined && !POINTS_GAMES.has(game);
  const out: ShotRecord[][] = [];
  for (const s of rack.shots) {
    const v = out.at(-1);
    const ended = pool && v !== undefined && v.at(-1)!.scored === 0 && !v.at(-1)!.isBreak;
    if (v && v[0]!.player === s.player && !ended) v.push(s);
    else out.push([s]);
  }
  return out;
}

/** Adds one match to the stats of the player in seat `seat`. */
export function addMatch(stats: PlayerStats, m: MatchRecord, seat: number): void {
  const finished = m.winner !== null;
  if (finished) {
    stats.matches++;
    if (m.winner === seat) stats.matchesWon++;
  }
  const length = tableLength(m.config.game);
  for (const rack of m.racks) {
    if (rack.winner !== null) {
      stats.racks++;
      if (rack.winner === seat) stats.racksWon++;
    }
    const all = rack.shots;
    all.forEach((s, i) => {
      if (s.player !== seat) return;
      stats.shots++;
      if (!legal(s)) stats.fouls++;
      if (isAttempt(s)) {
        stats.potAttempts++;
        if (legal(s) && s.potted.length) stats.pots++;
        const cue = ballAt(s.before, s.shot.ball);
        const target = ballAt(s.before, s.firstHit);
        if (cue && target && Math.hypot(target.x - cue.x, target.y - cue.y) >= length / 2) {
          stats.longAttempts++;
          if (legal(s) && s.potted.includes(s.firstHit!)) stats.longPots++;
        }
      }
      if (!s.isBreak && legal(s) && !s.potted.length) {
        const next = all[i + 1];
        if (next && next.player !== seat) {
          stats.safeties++;
          if (!legal(next) || !next.potted.length) stats.safetiesWon++;
        }
      }
    });
    const vs = visits(rack, m.config.game);
    vs.forEach((v, i) => {
      if (v[0]!.player !== seat) return;
      const points = v.reduce((n, s) => n + s.scored, 0);
      stats.highestBreak = Math.max(stats.highestBreak, points);
      const pointsGame = POINTS_GAMES.has(m.config.game);
      if (pointsGame && points >= 100) stats.centuries++;
      const won = rack.winner === seat && i === vs.length - 1;
      if (!won || pointsGame) return;
      if (i === 0 && v[0]!.isBreak) stats.breakAndRuns++;
      else if (i > 0 && isRunOut(rack, seat)) stats.runOuts++;
    });
  }
}

export interface StatsQuery {
  /** Player name, matched case-insensitively. */
  player: string;
  game?: MatchConfig['game'] | undefined;
}

/** Stats for one player over the given matches, optionally for one game. */
export function playerStats(matches: readonly MatchRecord[], q: StatsQuery): PlayerStats {
  const stats = emptyStats();
  const name = q.player.trim().toLowerCase();
  for (const m of matches) {
    // Drills have their own bests; they would skew match figures (a line-up is all pots).
    if (m.config.drill) continue;
    if (q.game && m.config.game !== q.game) continue;
    m.config.players.forEach((p, seat) => {
      if (p.trim().toLowerCase() === name) addMatch(stats, m, seat);
    });
  }
  return stats;
}

/** Human players seen in the records, most matches first. The computer is left out. */
export function knownPlayers(matches: readonly MatchRecord[]): string[] {
  const count = new Map<string, number>();
  for (const m of matches) {
    if (m.config.drill) continue;
    m.config.players.forEach((p, seat) => {
      if (m.config.ai !== null && seat === 1) return;
      count.set(p, (count.get(p) ?? 0) + 1);
    });
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([p]) => p);
}

/** "62%", or "–" with nothing to divide by. */
export const percent = (n: number, of: number): string => (of ? `${Math.round((100 * n) / of)}%` : '–');

/** Object balls on the table in a shot's `before` (the struck ball and the other cue balls aside). */
function objectsOn(s: ShotRecord, cues: ReadonlySet<string>): number {
  return s.before.filter((b) => b.length === 3 && !cues.has(b[0])).length;
}

/** Every visit's points (snooker) or legal pots (pool) for one player, in order. */
export function visitTotals(m: MatchRecord, seat: number): number[] {
  const out: number[] = [];
  for (const rack of m.racks)
    for (const v of visits(rack, m.config.game))
      if (v[0]!.player === seat) out.push(v.reduce((n, s) => n + s.scored, 0));
  return out;
}

/**
 * Racks a player cleared in one visit. Pool: a break-and-run or a run-out (everything left after
 * the break, not just the last few balls). Snooker: a visit that pots the
 * last ball to win the frame, starting with a red still on the table; a total clearance starts
 * with every ball on. Points games to a target and carom games have no clearances.
 */
export function clearances(m: MatchRecord, seat: number): { clearances: number; total: number } {
  const game = m.config.game;
  const snooker = game === 'snooker';
  if (!snooker && POINTS_GAMES.has(game)) return { clearances: 0, total: 0 };
  let clearances = 0;
  let total = 0;
  for (const rack of m.racks) {
    if (rack.winner !== seat || !rack.shots.length) continue;
    const vs = visits(rack);
    const v = vs.at(-1)!;
    if (v[0]!.player !== seat) continue;
    const cues = new Set(rack.shots.map((s) => s.shot.ball));
    const full = objectsOn(rack.shots[0]!, cues);
    const start = objectsOn(v[0]!, cues);
    if (snooker) {
      const last = v.at(-1)!;
      const cleared = legal(last) && objectsOn(last, cues) === 1 && last.potted.length === 1;
      const redOn = v[0]!.before.some((b) => b.length === 3 && /^red\d+$/.test(b[0]));
      if (!cleared || !redOn) continue;
      clearances++;
      if (start === full) total++;
      continue;
    }
    const first = vs.length === 1 && v[0]!.isBreak;
    if (first || isRunOut(rack, seat)) {
      clearances++;
      if (start === full) total++;
    }
  }
  return { clearances, total };
}

/**
 * Racks a player won without the opponent scoring: in pool, the opponent never potted a ball
 * (legally); in snooker and the other points games, the opponent ended the frame on 0 or less.
 */
export function whitewashes(m: MatchRecord, seat: number): number {
  let n = 0;
  for (const rack of m.racks) {
    if (rack.winner !== seat) continue;
    const them = 1 - seat;
    const theirs = rack.points
      ? rack.points[them]
      : rack.shots.filter((s) => s.player === them).reduce((t, s) => t + s.scored, 0);
    if ((theirs ?? 0) <= 0) n++;
  }
  return n;
}
