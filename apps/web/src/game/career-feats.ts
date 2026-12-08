import type { MatchGame } from './match';
import { visitWord } from './games';

/**
 * Your feats on the table over a career: the highest break (or run) in each game, how many 50+
 * and 100+ breaks, how many racks you've cleared in one visit, whitewashes, and your run of match
 * wins. Old Joe writes when you set a new best, pass a milestone or do something for the first
 * time.
 */
export interface CareerFeats {
  /** Highest break or run, by game. */
  best: Partial<Record<MatchGame, number>>;
  /** Breaks of 50 or more (centuries included), by game. */
  fifties: Partial<Record<MatchGame, number>>;
  /** Breaks of 100 or more, by game. */
  centuries: Partial<Record<MatchGame, number>>;
  /** Racks or frames cleared in one visit, by game. */
  clearances: Partial<Record<MatchGame, number>>;
  /** Clearances from the very first ball (a total clearance, or a break-and-run from the break). */
  totals: Partial<Record<MatchGame, number>>;
  /** Racks or frames won with the opponent scoring nothing. */
  whitewashes: number;
  /** Matches won in a row, now. */
  streak: number;
  bestStreak: number;
}

export const newFeats = (): CareerFeats => ({
  best: {},
  fifties: {},
  centuries: {},
  clearances: {},
  totals: {},
  whitewashes: 0,
  streak: 0,
  bestStreak: 0,
});

/** A career's feats, filling in anything an older save lacks. */
export const featsOf = (feats: Partial<CareerFeats> | undefined): CareerFeats => ({
  ...newFeats(),
  ...feats,
});

/**
 * Break milestones Joe writes about: the first break of `from`, then every `step` above it. Games
 * where a run is just a rack's worth of balls (nine-ball and the like) are judged on clearances
 * instead.
 */
export const BREAK_STEPS: Partial<Record<MatchGame, { from: number; step: number }>> = {
  snooker: { from: 10, step: 10 },
  billiards: { from: 25, step: 25 },
  'straight-pool': { from: 10, step: 10 },
  'balkline-47-2': { from: 10, step: 10 },
  'balkline-71-2': { from: 10, step: 10 },
  'three-cushion': { from: 3, step: 1 },
  pyramid: { from: 3, step: 1 },
};

/** Games where 50+ and 100+ breaks are worth counting. */
export const HUNDRED_GAMES = new Set<MatchGame>([
  'snooker',
  'billiards',
  'straight-pool',
  'balkline-47-2',
  'balkline-71-2',
]);

/** Points games other than snooker, played as one game to a target. */
const POINTS_UNIT = new Set<MatchGame>([
  'billiards',
  'three-cushion',
  'balkline-47-2',
  'balkline-71-2',
  'pyramid',
  'straight-pool',
  'one-pocket',
  'cowboy',
  'slosh',
]);

/** Milestones for counts: clearances, centuries, whitewashes. */
const COUNTS = [5, 10, 25, 50, 100, 250];
/** Match wins in a row worth a letter. */
const isStreakMilestone = (n: number) => n === 5 || n === 10 || n === 15 || (n >= 20 && n % 10 === 0);
/** Career match wins worth a letter. */
const WINS = [10, 25, 50, 100, 250, 500, 1000];

/** What you did in one match, for the feats. */
export interface MatchFeats {
  game: MatchGame;
  /** What Joe calls the game ("nine-ball", "six-reds"). */
  name: string;
  /** The reds in a snooker frame: the maximum is 147 with fifteen, 107 with ten, 75 with six. */
  reds?: number;
  won: boolean;
  /** Every visit's points or pots. */
  breaks: number[];
  clearances: number;
  /** Clearances from the very first ball. */
  totals: number;
  /** Racks or frames won this match with the opponent scoring nothing. */
  whitewashes: number;
  /** Career matches won, including this one. */
  careerWins: number;
}

export interface FeatNews {
  id: string;
  subject: string;
  body: string;
}

/** A snooker maximum with this many reds: a black with every red, then all the colours. */
export const maxBreak = (reds: number): number => reds * 8 + 27;

const NUMBER_WORDS: Record<number, string> = {
  147: 'One hundred and forty-seven',
  107: 'One hundred and seven',
  75: 'Seventy-five',
};

/** The word for clearing a rack in one visit, by game. */
export function clearanceWord(game: MatchGame): { one: string; many: string; did: string } {
  if (game === 'snooker') return { one: 'clearance', many: 'clearances', did: 'cleared the table' };
  return { one: 'run-out', many: 'run-outs', did: 'ran the table' };
}

/** Records one match's feats: the new state, Joe's letters, and a line or two for his talk. */
export function recordFeats(
  f0: CareerFeats,
  m: MatchFeats,
): {
  feats: CareerFeats;
  news: FeatNews[];
  lines: string[];
  /** A new best break (or run) in this game, and Joe's line about it, among `lines`. */
  best?: { score: number; line: string };
} {
  const f: CareerFeats = {
    ...f0,
    best: { ...f0.best },
    fifties: { ...f0.fifties },
    centuries: { ...f0.centuries },
    clearances: { ...f0.clearances },
    totals: { ...f0.totals },
  };
  const news: FeatNews[] = [];
  const lines: string[] = [];
  let best: { score: number; line: string } | undefined;
  const g = m.game;
  const word = visitWord(g);
  const top = Math.max(0, ...m.breaks);
  const prev = f.best[g] ?? 0;
  const steps = BREAK_STEPS[g];
  const tag = `${g}-${m.careerWins}`;

  // A maximum, with however many reds: worth a letter even when a longer frame has a bigger best.
  const reds = m.reds ?? 15;
  const max = g === 'snooker' && top >= maxBreak(reds);
  if (max) {
    const n = NUMBER_WORDS[maxBreak(reds)] ?? String(maxBreak(reds));
    const more =
      reds === 15
        ? 'Fifteen reds, fifteen blacks'
        : `${reds === 6 ? 'Six' : reds} reds, ${reds === 6 ? 'six' : reds} blacks`;
    news.push({
      id: `maximum-${tag}`,
      subject: reds === 15 ? 'A maximum!' : `A ${m.name} maximum!`,
      body:
        `${n}. A maximum, kid. ${more}, all the colours. I've been in this game forty years and I've ` +
        'seen it done in the room three times. Now four. I had to sit down.',
    });
    lines.push('A maximum. A MAXIMUM.');
  }

  // Breaks: a new best, a new milestone, the 50s and 100s.
  if (top > prev) f.best[g] = top;
  if (steps && top > prev && !max) {
    if (top >= steps.from) {
      // The highest milestone this break passed that the old best hadn't.
      const mark = steps.from + Math.floor((top - steps.from) / steps.step) * steps.step;
      if (mark > prev)
        news.push({
          id: `break-${g}-${mark}`,
          subject: `Your first ${mark}+ ${word} at ${m.name}`,
          body: breakLetter(m.name, word, top, prev, mark, g),
        });
      else
        news.push({
          id: `best-${g}-${top}`,
          subject: `New high ${word} at ${m.name}: ${top}`,
          body: `${top}. That's your best ${word} at ${m.name}, past the ${prev} you had. Small steps, kid, but they add up.`,
        });
      best = { score: top, line: `A ${top} ${word}: your best yet at ${m.name}.` };
      lines.push(best.line);
    }
  }
  if (HUNDRED_GAMES.has(g)) {
    const fifty = m.breaks.filter((b) => b >= 50).length;
    const hundred = m.breaks.filter((b) => b >= 100).length;
    const was50 = f.fifties[g] ?? 0;
    const was100 = f.centuries[g] ?? 0;
    f.fifties[g] = was50 + fifty;
    f.centuries[g] = was100 + hundred;
    const c = passed(was100, was100 + hundred);
    if (c && c > 1)
      news.push({
        id: `centuries-${g}-${c}`,
        subject: `${c} centuries`,
        body: `That's ${c} hundred-${word}s at ${m.name} now. When you started you couldn't make ${steps?.from ?? 10}. I keep the list, you know. It's getting long.`,
      });
    const h = passed(was50, was50 + fifty);
    if (h && h > 1)
      news.push({
        id: `fifties-${g}-${h}`,
        subject: `${h} breaks of 50 or more`,
        body: `${h} fifty-plus ${word}s at ${m.name}. That's the difference between a player and a potter: you keep scoring when you get in.`,
      });
  }

  // Clearances.
  if (m.clearances) {
    const w = clearanceWord(g);
    const was = f.clearances[g] ?? 0;
    const now = was + m.clearances;
    f.clearances[g] = now;
    const wasTotal = f.totals[g] ?? 0;
    f.totals[g] = wasTotal + m.totals;
    if (!was)
      news.push({
        id: `clear-${g}-1`,
        subject: `You ${w.did}`,
        body:
          g === 'snooker'
            ? `Your first clearance at ${m.name}: in off the last red and every colour after it, one visit. That's when they stop seeing you as a kid with a cue and start seeing a snooker player.`
            : `You ${w.did} at ${m.name}. One visit, rack over. The other player just sat there and watched. Get used to that feeling.`,
      });
    const c = passed(was, now);
    if (c && c > 1)
      news.push({
        id: `clear-${g}-${c}`,
        subject: `${c} ${w.many} at ${m.name}`,
        body: `${c} times you've ${w.did} at ${m.name} now. ${c >= 25 ? "That's not a good day any more, that's how you play." : 'Keep counting. I am.'}`,
      });
    if (m.totals && !wasTotal)
      news.push({
        id: `total-${g}`,
        subject: g === 'snooker' ? 'A total clearance' : 'Break and run',
        body:
          g === 'snooker'
            ? 'Every ball, from the first red to the black, in one visit. A total clearance. Your opponent never got out of the chair.'
            : `You broke and ran the rack at ${m.name}. They never got off their seat. That's the dream, that is.`,
      });
    lines.push(m.clearances > 1 ? `${m.clearances} ${w.many} in one match!` : `And you ${w.did}. Lovely.`);
  }

  // Whitewashes: a rack or frame where the opponent never scored.
  if (m.whitewashes) {
    const was = f.whitewashes;
    f.whitewashes += m.whitewashes;
    const unit = g === 'snooker' ? 'frame' : POINTS_UNIT.has(g) ? 'game' : 'rack';
    const nothing = POINTS_UNIT.has(g) || g === 'snooker' ? 'scored a point' : 'potted a ball';
    lines.push(
      m.whitewashes > 1
        ? `${m.whitewashes} ${unit}s where they never ${nothing}. Brutal.`
        : `A whitewash ${unit}: they never ${nothing}.`,
    );
    if (!was)
      news.push({
        id: 'whitewash-1',
        subject: 'Your first whitewash',
        body: `A whole ${unit} of ${m.name} and your opponent never ${nothing}. Not one. Ruthless, kid. I like ruthless.`,
      });
    const c = passed(was, f.whitewashes);
    if (c && c > 1)
      news.push({
        id: `whitewash-${c}`,
        subject: `${c} whitewashes`,
        body: `That's ${c} racks and frames now where the other player never got on the scoreboard. They'll start conceding in the car park.`,
      });
  }

  // Match wins: in a row, and in all.
  f.streak = m.won ? f.streak + 1 : 0;
  f.bestStreak = Math.max(f.bestStreak, f.streak);
  if (m.won && isStreakMilestone(f.streak))
    news.push({
      id: `winrun-${f.streak}-${m.careerWins}`,
      subject: `${f.streak} wins in a row`,
      body:
        f.streak >= 20
          ? `${f.streak} matches without losing. I've stopped telling people about it, they think I'm making it up.`
          : f.streak >= 10
            ? `Ten straight wins${f.streak > 10 ? `, then ${f.streak - 10} more` : ''}. Nobody on the circuit wants to draw you right now. Keep it going.`
            : 'Five matches on the bounce. That is what form looks like. Ride it.',
    });
  if (m.won && f.streak > 1 && f.streak === f.bestStreak && f.streak >= 5 && !isStreakMilestone(f.streak))
    lines.push(`That's ${f.streak} wins in a row, your best run yet.`);
  if (m.won && WINS.includes(m.careerWins))
    news.push({
      id: `wins-${m.careerWins}`,
      subject: `${m.careerWins} career wins`,
      body: `That was match win number ${m.careerWins}. ${m.careerWins >= 100 ? 'Triple figures. Not many get there.' : 'I remember the first one. You were shaking.'}`,
    });
  return { feats: f, news, lines, ...(best ? { best } : {}) };
}

/** The highest count milestone crossed going from `was` to `now`, if any (1 counts). */
function passed(was: number, now: number): number | null {
  const all = [1, ...COUNTS].filter((c) => was < c && c <= now);
  return all.at(-1) ?? null;
}

function breakLetter(
  name: string,
  word: string,
  top: number,
  prev: number,
  mark: number,
  g: MatchGame,
): string {
  const first =
    prev === 0 ? `Your first ${word} worth talking about at ${name}` : `Your best ${word} at ${name}`;
  const praise =
    g === 'snooker' && mark >= 100
      ? "A century. A proper, honest century. Frame it. Well, you can't frame a break, but you know what I mean."
      : g === 'snooker' && mark >= 50
        ? "Fifty-plus. That's where the good players live. You're one of them now."
        : top >= 2 * Math.max(1, prev)
          ? "You've doubled your best. Don't stop there."
          : "Every ten points you add is another visit where they don't get to the table.";
  return `${first}: ${top}${prev ? `, past the ${prev} you had` : ''}. That's ${mark} or more for the first time. ${praise}`;
}
