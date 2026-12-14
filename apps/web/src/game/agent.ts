import { Rng } from '@cuesports/shared';
import {
  careerEvent,
  EVENTS,
  enter,
  enterDraw,
  matchLevel,
  topSeed,
  YOU,
  venueOf,
  nextOpponent,
  opponent,
  recordMatch,
  drawSize,
  leftAfter,
  rounds,
  roundName,
  tierOpen,
  topTier,
  VENUES,
  type CareerEvent,
  type CareerRun,
  type CareerMessage,
  type CareerState,
} from './career';
import type { MatchGame } from './match';
import {
  chooseNickname,
  isRival,
  nicknameChoices,
  nicknameEarned,
  nicknameFits,
  semisReached,
  signSponsor,
  sponsorable,
  sponsorOffer,
} from './economy';
import { FORMATS, isTourEvent, MAJOR_FIELD, type TourEvent } from './tour-events';
import { QSCHOOL_FIELD, tourDef, tourField, tourPlayer, type TourId } from './roster';
import { featsOf, recordFeats } from './career-feats';
import { formWord } from './players';
import {
  bankEvent,
  canSpecialise,
  CARD_CUT,
  CARD_SEASONS,
  cardSecured,
  challengeKey,
  CHALLENGE_CARDS,
  endTourSeason,
  hasCard,
  membership,
  ordinal,
  rankOf,
  ranking,
  rankingKey,
  drawFor,
  finishYourEvent,
  playTourWeek,
  qschoolFree,
  qschoolResult,
  QSCHOOL_CARD_ROUND,
  QSCHOOL_CARDS,
  QSCHOOL_PLACES,
  QSCHOOL_WEEK,
  tourCeiling,
  tourStanding,
  tourWeekEvents,
  wildcard,
} from './tours';
import {
  cost,
  eligibility,
  joeCovers,
  livingCost,
  membershipFee,
  nextWeek,
  pay,
  seasonSummary,
  spend as spendMoney,
  weekEvents,
  winnings,
  WEEKS,
} from './season';
import {
  addLevelXp,
  addXp,
  ATTRS,
  ceilingFor,
  matchXp,
  playedGame,
  rust,
  spendPoint,
  sumXp,
  trainingXp,
  type Attr,
  type Ratings,
  type Training,
} from './attributes';

/**
 * Old Joe, your agent. He books your events, sets you a target for each one and talks you through
 * it: before, between matches and after. His confidence in you rises and falls with how you do
 * against his targets. Everything he says comes from templates picked with a seeded RNG, so it
 * works offline and is the same every time for the same career.
 */

export const AGENT = { name: 'Old Joe', initials: 'OJ' } as const;

export interface IntroCard {
  title: string;
  text: string;
}

/** The first time you open the career: who you are, who Joe is, how it works. */
export const INTRO: IntroCard[] = [
  {
    title: 'So you want to play',
    text:
      "You're young, you're hungry and you can hold a cue. You want to get as far as this game will take " +
      "you, any way you can. Pool, snooker, billiards: you don't care, as long as there's a table and a " +
      'trophy at the end of it.',
  },
  {
    title: 'Meet Old Joe',
    text:
      "\"Name's Joe. Old Joe, they call me, and they're not wrong. I've been getting players on tables for " +
      "forty years. I've seen you play. You're raw, but there's something there. You do the potting, I'll " +
      'do the phoning. Deal?"',
  },
  {
    title: 'Anything going',
    text:
      '"I\'ll get you into anything I can find. Nine-ball one week, six-reds the next, a billiards handicap ' +
      "after that. That's how you learn. I'll tell you what I expect before each event, and I'll tell you " +
      'straight how you did after."',
  },
  {
    title: 'Up the ladder',
    text:
      '"Pub first, then the clubs, then the halls, then the arena. Win where you are and the phone starts ' +
      "ringing. Beat my targets and I'll get you better bookings. Miss them and, well, we'll talk. Now, " +
      'chalk up."',
  },
];

// ---------------------------------------------------------------------------------------------
// Words

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng.next() * xs.length)]!;

/** What Joe calls the game. */
export function gameName(e: CareerEvent): string {
  const names: Partial<Record<MatchGame, string>> = {
    'nine-ball': 'nine-ball',
    'ten-ball': 'ten-ball',
    english: 'UK eight-ball',
    snooker: e.reds === 6 ? 'six-reds' : e.reds === 10 ? 'ten-reds snooker' : 'snooker',
    billiards: 'English billiards',
    'three-cushion': 'three-cushion',
    pyramid: 'Russian pyramid',
    'straight-pool': 'straight pool',
    'chinese-8ball': 'Chinese eight-ball',
    'balkline-47-2': 'balkline',
    'balkline-71-2': 'balkline',
  };
  return names[e.game] ?? e.game;
}

/** Joe's line about the game, and how it's played (for the first time you ever play it). */
function gameAbout(e: CareerEvent): [string, string] {
  const about: Partial<Record<MatchGame, [string, string]>> = {
    'nine-ball': [
      "Nine-ball. Rack 'em, break 'em, run 'em out, and don't you dare leave the nine hanging.",
      'Hit the lowest ball first every time. Whoever pots the nine wins the rack, however it goes down.',
    ],
    'ten-ball': [
      "Ten-ball. Call your shots. There's no slop in this one, so no lucky pots.",
      'Lowest ball first, and you call the ball and pocket. Pot the ten, legally called, to win the rack.',
    ],
    english: [
      'UK eight-ball. Small table, tight pockets, and the black ends everything.',
      'Reds or yellows: clear your seven, then the black. Two shots after a foul, so keep it clean.',
    ],
    snooker: [
      e.reds === 15
        ? 'Full-size snooker. Fifteen reds, the big table and the long frames. Patience.'
        : `${e.reds === 6 ? 'Six-reds' : 'Ten-reds'}. Snooker, but quicker. Bigger table, smaller pockets. Don't panic.`,
      'Red, then a colour, then a red. When the reds are gone, the colours in order. Most points wins the frame.',
    ],
    billiards: [
      "English billiards. Old game, gentleman's game. Keep the balls together and keep scoring.",
      'Three balls. Pots, in-offs and cannons all score. First to the target wins.',
    ],
    'three-cushion': [
      "Three-cushion. No pockets at all. It's geometry with a cue.",
      'Hit both other balls, with at least three cushions before the second one. One point each time.',
    ],
    'straight-pool': [
      "Straight pool. Fourteen and one: no ball's worth more than another, so it's all about the next shot.",
      'Call any ball, any pocket. One point a ball. With one left, the other fourteen go back up and you keep going.',
    ],
    'chinese-8ball': [
      'Chinese eight-ball. Big table, tight pockets, and the break has to be a proper one.',
      'Stripes or solids, then the black. Foul and they get ball in hand anywhere.',
    ],
    'balkline-47-2': [
      "Balkline. Carom with lines on the cloth, so you can't just nurse them along one cushion.",
      'Hit both other balls. Leave them both in one panel and you only get a couple of shots before one has to come out.',
    ],
    'balkline-71-2': [
      "Balkline. Carom with lines on the cloth, so you can't just nurse them along one cushion.",
      'Hit both other balls. Leave them both in one panel and you only get a couple of shots before one has to come out.',
    ],
    pyramid: [
      "Russian pyramid. Pockets barely wider than the balls. Hit 'em firm and hit 'em straight.",
      'Any ball can be potted, by any ball. First to eight wins the frame.',
    ],
  };
  const name = gameName(e);
  return about[e.game] ?? [`${name[0]!.toUpperCase()}${name.slice(1)} this week.`, ''];
}

/**
 * How the game is played, in a couple of sentences: shown on the event's opening screen the first
 * time you ever play it (on this device, whatever the career), or null if Joe has nothing to add.
 */
export function gamePrimer(e: CareerEvent): string | null {
  return gameAbout(e)[1] || null;
}

/** What Joe expects, as a phrase: "win a match", "make the semis", "win it". */
export function targetText(e: CareerEvent, target: number): string {
  const n = rounds(e);
  if (e.field && target >= n) return `make the last ${leftAfter(e, n)}`;
  if (target >= n) return 'win it';
  if (target === n - 1) return 'make the final';
  if (target === n - 2 && n >= 3) return 'make the semis';
  if (target === n - 3 && n >= 4) return 'make the quarters';
  if (e.qualifying && target === e.qualifying) return 'come through qualifying';
  const name = roundName(e, target);
  if (name.startsWith('Last')) return `reach the ${name.toLowerCase()}`;
  return target <= 1 ? 'win a match' : `win ${target} matches`;
}

// ---------------------------------------------------------------------------------------------
// Targets and confidence

/** Events already played at a tier, and titles won there. */
function record(state: CareerState, tier: number): { played: number; titles: number } {
  let played = 0;
  let titles = 0;
  for (const l of state.log) {
    if (careerEvent(l.event)?.tier !== tier) continue;
    played++;
    if (l.champion) titles++;
  }
  return { played, titles };
}

/** Where a tier is, in Joe's words. */
const TIER_PLACES = ['the pubs', 'the clubs', 'the halls', 'the arena'];

/** Joe's target for an event and his reasons for it, part by part. */
export interface TargetModel {
  target: number;
  reasons: string[];
}

/** How your last few events went against Joe's targets: −2 (well short) to 2 (well past), or null. */
function recentForm(state: CareerState): number | null {
  const recent = state.log.slice(-4);
  if (recent.length < 2) return null;
  const sum = recent.reduce((a, l) => a + Math.max(-2, Math.min(2, l.reached - l.target)), 0);
  return sum / recent.length;
}

/**
 * Joe's expectation, weighed up the way a manager would: what you've done at this level (events
 * played, titles), how you've been going lately against his targets, his confidence in you, where
 * you're ranked (a player ranked 4th should be making semi-finals), and what's at stake for your
 * tour card. Each part is a number of matches; they're added (the ranking pulls the total halfway
 * towards what that ranking is worth) and rounded. A seed's byes don't count: the target is matches
 * won from where you come in. Q-School is about the card alone, and a title you hold is defended.
 */
export function targetModel(state: CareerState, e: CareerEvent, start = 0): TargetModel {
  const n = rounds(e);
  const tour = isTourEvent(e) ? e : null;
  if (tour?.kind === 'qschool')
    return {
      target: QSCHOOL_CARD_ROUND,
      reasons: [
        `It's all about the card, and the card goes to everyone who makes the last ${leftAfter(e, QSCHOOL_CARD_ROUND)}. ` +
          "There's nothing else to play for this week.",
      ],
    };
  if ((state.best[e.id] ?? 0) >= n)
    return {
      target: n,
      reasons: [
        "You won this the last time you played it. Champions don't hand their titles back: defend it.",
      ],
    };
  const { played, titles } = record(state, e.tier);
  const where = tour ? 'on the tour' : `in ${TIER_PLACES[e.tier] ?? 'events like this'}`;
  const reasons: string[] = [];

  // Experience: a match on your first visit, then another round for every couple of events.
  let wins = 1 + Math.min(3, Math.floor(played / 2));
  if (played === 0) reasons.push(`It's your first event ${where}. Win a match and you've shown you belong.`);
  else if (played < 2)
    reasons.push(`One event ${where} under your belt. Time to start going a round further.`);
  else
    reasons.push(
      `You've played ${played} events ${where} now. Every couple you play, I expect another round out of you.`,
    );
  if (titles > 0) {
    wins += 1;
    reasons.push(
      `You've won ${titles === 1 ? 'a title' : `${titles} titles`} ${where}, so you know how to go deep.`,
    );
  }

  // Form: beating his targets lately raises the bar; falling short eases it.
  const form = recentForm(state);
  if (form !== null && form >= 0.75) {
    wins += 0.6;
    reasons.push("You've beaten my target in your last few events. I'm asking for a bit more.");
  } else if (form !== null && form <= -0.75) {
    wins -= 0.6;
    reasons.push("Your last few haven't gone to plan, so I'm easing off a touch. Get a run going.");
  }

  // Confidence: his belief in you.
  if (state.confidence >= 75) {
    wins += 0.5;
    reasons.push("And the way you're playing, I'm raising the bar a notch.");
  } else if (state.confidence <= 25) {
    wins -= 0.5;
    reasons.push("You've lost a bit of belief lately. Let's keep it simple and build it back.");
  }

  let expected = start + wins;

  // Ranking: where you stand says how far you should go. Ranked r, you should be among the last r.
  if (tour) {
    const r = rankOf(state, rankingKey(tour));
    const total = ranking(state, rankingKey(tour)).length;
    if (r !== null && played > 0 && r <= Math.min(32, total / 2)) {
      const byRank = Math.max(1, n - Math.ceil(Math.log2(Math.max(1, r))));
      if (Math.abs(byRank - expected) >= 0.5) {
        expected = (expected + byRank) / 2;
        reasons.push(
          byRank > expected - 0.5
            ? `At your ranking, you should be reaching the ${roundName(e, byRank).toLowerCase()}.`
            : "At your ranking, I'm not asking for more than that.",
        );
      }
    }
    // The card: kept by the top of the ranking at the end of its last season.
    const m = membership(state, tour.tour);
    const cardEnds =
      tour.kind !== 'challenge' &&
      m?.card?.until === state.season &&
      !hasCard(state, tour.tour, state.season + 1) &&
      (rankOf(state, tour.tour) ?? 999) > CARD_CUT;
    const cardOnLine =
      tour.kind === 'challenge' &&
      !hasCard(state, tour.tour) &&
      !cardSecured(state, tour.tour) &&
      (rankOf(state, challengeKey(tour.tour)) ?? 999) > CHALLENGE_CARDS;
    if (cardEnds) {
      expected += 0.75;
      reasons.push(
        `Your card runs out at the end of the season and only the top ${CARD_CUT} keep theirs. You need ranking money, so I want more from this one.`,
      );
    } else if (cardOnLine) {
      expected += 0.5;
      reasons.push(
        `The top ${CHALLENGE_CARDS} on the Challenge Tour get a card. Every round counts towards it.`,
      );
    }
  }

  const target = Math.max(start + 1, Math.min(n, Math.round(expected)));
  if (start > 0)
    reasons.push(
      `You're seeded into the ${roundName(e, start).toLowerCase()}: byes aren't wins, so I'm counting from there.`,
    );
  if (target >= n && !e.field)
    reasons.push("Nothing short of the trophy will do, and you're good enough to get it.");
  return { target, reasons };
}

/** Joe's target for an event (see targetModel). */
export function targetFor(state: CareerState, e: CareerEvent, start = 0): number {
  return targetModel(state, e, start).target;
}

/**
 * Why Joe set the target he did, in his words: each part of targetModel's reckoning that applied.
 * (`target` is the one he set: kept for the callers, it's the model's own.)
 */
export function targetReasons(state: CareerState, e: CareerEvent, target: number, start = 0): string[] {
  void target;
  return targetModel(state, e, start).reasons;
}

/** The format of an event, as label and value pairs: the game, the draw, the races and the money. */
export function formatFacts(e: CareerEvent, run?: CareerRun): { label: string; value: string }[] {
  const n = rounds(e);
  const races = e.raceTo.slice(0, n);
  const race = (r: number) => (e.game === 'snooker' ? `best of ${r * 2 - 1}` : `race to ${r}`);
  const first = races[0] ?? 1;
  const last = races[n - 1] ?? first;
  const facts = [
    { label: 'Game', value: gameName(e)[0]!.toUpperCase() + gameName(e).slice(1) },
    { label: 'Venue', value: venueOf(e).name },
    {
      label: 'Draw',
      value: `${drawSize(e)} players, ${n} round${n === 1 ? '' : 's'}${
        e.field ? `, playing down to the last ${leftAfter(e, n)}` : ''
      }`,
    },
    {
      label: 'Matches',
      value: e.target
        ? `one game to ${e.target} points`
        : first === last
          ? `${race(first)} throughout`
          : `${race(first)} at first, ${race(last)} in the ${e.field ? 'last round' : 'final'}`,
    },
  ];
  if (e.qualifying)
    facts.push({
      label: 'Qualifying',
      value: `${e.qualifying === 1 ? 'One round' : `${e.qualifying} rounds`} before the venue`,
    });
  if (run?.start)
    facts.push({ label: 'You start', value: `In the ${roundName(e, run.start).toLowerCase()} (seeded)` });
  return facts;
}

/**
 * Joe's target while you're still in the event, for a glance mid-tournament: "Target: make the
 * semis · 1 more win", or "Target met" once you've got there. Null outside an event.
 */
export function targetProgress(run: CareerRun | null | undefined): string | null {
  const e = run && careerEvent(run.event);
  if (!run || !e || run.target === undefined) return null;
  const want = `Target: ${targetText(e, run.target)}`;
  const more = run.target - run.round;
  if (more <= 0) return `${want} · target met`;
  return `${want} · ${more} more win${more === 1 ? '' : 's'}`;
}

/** How confidence moves for a result against the target. */
export function confidenceDelta(reached: number, target: number, champion: boolean): number {
  const diff = reached - target;
  if (champion) return diff >= 0 ? 12 + 3 * diff : 12;
  if (diff > 0) return 6 + 2 * diff;
  if (diff === 0) return 4;
  return diff === -1 ? -5 : -9;
}

export const confidenceBand = (c: number): string =>
  c >= 80
    ? 'Over the moon'
    : c >= 60
      ? 'Believes in you'
      : c >= 40
        ? 'Hopeful'
        : c >= 20
          ? 'Worried'
          : 'Losing patience';

// ---------------------------------------------------------------------------------------------
// Talks

/** Joe's talk before an event. */
export function preTalk(
  state: CareerState,
  e: CareerEvent,
  target: number,
  seed: number,
  run?: CareerRun,
): string[] {
  const rng = new Rng(seed);
  const venue = venueOf(e);
  const holder = (state.best[e.id] ?? 0) >= rounds(e);
  const opener = isTourEvent(e)
    ? tourStanding(state, e)
    : holder
      ? pick(rng, [
          `Back to ${venue.name}. You're the champion here, so everyone wants your scalp.`,
          `${e.title} again. You won it last time, and they haven't forgotten.`,
        ])
      : pick(rng, [
          `Right, I've got you in the ${e.title}.`,
          `Good news: ${venue.name} have a spot for you in the ${e.title}.`,
          `Took some phoning, but you're in the ${e.title}.`,
        ]);
  const top = run ? topSeed(run) : null;
  const t = top && opponent(top.id);
  const field =
    isTourEvent(e) && e.kind !== 'challenge' && e.kind !== 'qschool'
      ? drawTalk(state, e, run)
      : t && e.field
        ? `${t.name}'s the top seed. ${t.style}, that one. Different section, so you won't meet.`
        : t
          ? pick(rng, [
              `${t.name}'s the top seed, in the other half. ${t.style}, that one.`,
              `Watch out for ${t.name}, the top seed. ${t.style}, that one. If you're both still standing at the end, it's you and them.`,
            ])
          : '';
  const want = targetText(e, target);
  // The target itself is on the card under the talk, so Joe only sets the tone here.
  void want;
  const ask =
    state.confidence < 30
      ? 'I need a result here. I mean it, kid.'
      : state.confidence >= 75
        ? pick(rng, [
            "I think you've got this one. People are watching now.",
            "You're ready. Go and show them.",
          ])
        : pick(rng, ['You know what I want from this one.', "Hit my target and I'll be happy."]);
  const tour = isTourEvent(e)
    ? {
        challenge: 'Every round you win is ranking money.',
        ranking: formatTalk(e),
        major: formatTalk(e),
        qschool:
          `Q-School. ${drawSize(e)} players, no prize money, and nobody cares: win four matches, make the last ` +
          `${leftAfter(e, rounds(e))} and you're on the ${tourDef(e.tour).name} for ${CARD_SEASONS} seasons. ` +
          "There's no final. Four wins is the whole job, and nothing else matters this week.",
        finals: "The Tour Finals. Only the top eight get here. You've earned this.",
      }[e.kind]
    : null;
  const nick = state.nickname ? [`Go on, ${state.nickname}. Show them why they call you that.`] : [];
  // Two paragraphs, as he'd say it: the event and the draw, then what he wants from you.
  const para = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' ');
  return [para([opener, gameAbout(e)[0], field, tour]), para([ask, ...nick])].filter(Boolean);
}

/** What kind of event it is, in Joe's words. */
function formatTalk(e: TourEvent): string {
  // The format note above the talk gives the size of the draw and who's in it: Joe adds what it means.
  switch (e.format) {
    case 'open32':
      return 'Ranking money. Every round you win moves you up the table.';
    case 'open64':
      return e.kind === 'major'
        ? "The big open of the year, and a major's money."
        : "The early races are short, so nobody's safe, the top seeds included.";
    case 'qualifiers':
      return 'A little money for a qualifying win, the real money at the venue.';
    case 'masters':
      return 'The Masters. No qualifying, no amateurs. The best on the tour. Enjoy it.';
    case 'championship':
      return 'The Championship. The big one.';
    default:
      return "The Tour Finals. Only the top eight get here. You've earned this.";
  }
}

/** Joe on the draw: how many are in it, where you come in, and who to watch. */
function drawTalk(state: CareerState, e: TourEvent, run?: CareerRun): string {
  const f = FORMATS[e.format];
  const start = run?.start ?? 0;
  const r = rankOf(state, e.tour) ?? 999;
  const seeded = hasCard(state, e.tour) && r <= f.seeds;
  const top = run ? topSeed(run) : null;
  const t = top && opponent(top.id);
  const watch = t ? ` ${t.name}'s the top seed. ${t.style}, that one.` : '';
  if (start > 0) return `You're seeded ${ordinal(r)}: no qualifying for you.${watch}`;
  if (e.qualifying) return `You're in qualifying: the tour hall first, then the venue.${watch}`;
  if (seeded) return `You're seeded ${ordinal(r)}, so the big names are in other parts of the draw.${watch}`;
  return watch.trim();
}

/** How Joe puts each style across a table: what to expect, not the label on the card. */
const STYLE_TALK: Record<string, readonly string[]> = {
  'Heavy scorer': [
    "Give them one chance and they'll score off it all day.",
    'Miss and sit down: they score heavy.',
  ],
  'Safety specialist': [
    "They'll tie you up all afternoon if you let them. Be patient with the safety.",
    "Won't give you a thing. You'll have to earn every chance.",
  ],
  'Fast and fearless': [
    "Quick and fearless: they'll go for everything. Let them, and wait for the miss.",
    "Shoots first, thinks later. Don't get dragged into their pace.",
  ],
  'Grinds you down': [
    "They'll make it long and ugly. Don't let it get to you.",
    'A grinder. Expect a long one, and keep your head.',
  ],
  'Silky cue action': [
    'Lovely cue action: the white goes where they want it. Make them take on hard balls.',
    "Plays it pretty. Don't stand there admiring it.",
  ],
  'Long-pot merchant': [
    "They'll pot from anywhere, so don't leave them anything long.",
    "Nothing's safe from distance with them. Keep the white tight to a cushion.",
  ],
  'Tactical genius': [
    "Clever player. They'll be two shots ahead of you, so think it through.",
    "Sharp tactically. Don't get drawn into a chess match you can't win.",
  ],
  'Streaky but deadly': [
    "When they're on, they're unplayable. When they're not, they're not. Make them wait.",
    'Hot and cold. Catch them cold.',
  ],
  'Ice in the veins': [
    "Nothing rattles them. Don't wait for them to crack, because they won't.",
    "Big-match player. The tight frames won't bother them, so don't count on it.",
  ],
  'Never misses a short one': [
    "Leave them anything close and it's gone. Keep it long.",
    "Don't leave them a short one. They don't miss them.",
  ],
  'Old head, young legs': [
    "Been around, knows every trick, and still has the eyesight. Don't let them settle.",
    "Experienced. They won't beat themselves.",
  ],
  'Breaks like thunder': [
    "Don't underestimate the break, mind. Phenomenal. They'll get two or three off it before you're out of the chair.",
    "And watch the break: they hit it harder than anyone. Something's going in most times.",
  ],
};

/** Games where the break spreads a full rack and something usually goes in. */
const RACK_BREAK = new Set<MatchGame>([
  'nine-ball',
  'ten-ball',
  'english',
  'chinese-8ball',
  'cowboy',
  'slosh',
]);

/** How strong they are, in Joe's words: nothing to say below a decent pro. */
function strengthTalk(rng: Rng, level: number): string {
  if (level >= 6.5)
    return pick(rng, ["One of the very best. You'll need your A-game.", 'World-class. No easy frames.']);
  if (level >= 5.5) return pick(rng, ['Very strong.', 'Top player.', 'Very good player, this one.']);
  if (level >= 4.5) return pick(rng, ['Decent pro.', 'Solid player.']);
  return '';
}

/**
 * Joe's read on the next opponent: how good, what they're happiest at, how they play. A straight-pool
 * player who breaks like thunder gets a remark of their own: a straight-pool break is a safety.
 */
function scoutTalk(
  rng: Rng,
  style: string,
  level: number,
  specialty: MatchGame | undefined,
  e: CareerEvent,
): string {
  const strong = strengthTalk(rng, level);
  const home = specialty && specialty !== e.game ? gameName({ ...e, game: specialty }) : '';
  const theirs = specialty && specialty === e.game;
  // A big break only matters where the break pots balls: elsewhere it's just a hard hitter.
  const lines =
    style === 'Breaks like thunder' && !RACK_BREAK.has(e.game)
      ? ["Hits the ball hard. Doesn't always know where the white's going, so keep it tight."]
      : STYLE_TALK[style];
  const play = lines ? pick(rng, lines) : `${style}, that one.`;
  if (style === 'Breaks like thunder' && specialty === 'straight-pool' && home) {
    return [
      strong,
      "A straight-pool player by trade, and that's a game where you don't even get to hit the break properly.",
      "All that bottled up, so they take it out on a rack like this. Phenomenal break. Don't underestimate it.",
    ]
      .filter(Boolean)
      .join(' ');
  }
  const game = home
    ? pick(rng, [`More of a ${home} player, really,`, `They'd sooner be playing ${home},`])
    : theirs
      ? pick(rng, [
          'And this is their game, too.',
          `${gameName(e)[0]!.toUpperCase()}${gameName(e).slice(1)}'s their best game.`,
        ])
      : '';
  // "More of a straight-pool player, really, but don't underestimate the break..."
  const but = play.replace(/^And /, '');
  const joined = home
    ? `${game} but ${but[0]!.toLowerCase()}${but.slice(1)}`
    : [game, play].filter(Boolean).join(' ');
  return [strong, joined].filter(Boolean).join(' ');
}

/** Joe's line after a match you won, before the next round. */
export function betweenRounds(state: CareerState, seed: number, stat?: string): string[] {
  const run = state.run;
  const e = run && careerEvent(run.event);
  const opp = run && nextOpponent(run);
  if (!run || !e || !opp) return [];
  const rng = new Rng(seed);
  const o = opponent(opp.id);
  const left = rounds(e) - run.round;
  const won =
    e.qualifying && run.round === e.qualifying && left > 3
      ? pick(rng, [
          'Through qualifying! Now the venue: proper crowd, proper tables. Enjoy it, and then win.',
          "That's qualifying done. You're in the main draw, kid. The money starts here.",
        ])
      : e.field
        ? left === 1
          ? pick(rng, [
              `One more. Win this and you're in the last ${leftAfter(e, rounds(e))}.`,
              "One match from a tour card, kid. Don't think about the card. Think about the next shot.",
              "That's the hard part done. Now the hardest part.",
            ])
          : left === 2
            ? pick(rng, [
                `Last ${leftAfter(e, run.round)}. Two more and you're through.`,
                'Halfway there. The room gets quieter from here.',
              ])
            : pick(rng, ['Nice work.', 'Job done.', 'Through. No fuss, no drama. I like that.'])
        : left === 1
          ? pick(rng, [
              'One more. Just one more.',
              "You're in the final, kid. Breathe.",
              "Final's yours to take. Don't look at the trophy yet.",
              "That's the hard part done. Now the hardest part.",
            ])
          : left === 2
            ? pick(rng, [
                "Semi-finals. Now we're talking.",
                'Last four. The room gets quieter from here.',
                'Good. Two more like that and we celebrate.',
              ])
            : pick(rng, [
                'Nice work.',
                "That's more like it.",
                'Job done.',
                'Good. Keep that going.',
                'Through. No fuss, no drama. I like that.',
                "That'll do. Don't celebrate, there's more to play.",
                'Tidy. Get a drink of water and sit down.',
              ]);
  // The next match, the way he'd say it across a table: who, what they're like, how they look,
  // and how you've done against them, in one breath, naming them once.
  const round = roundName(e, run.round).toLowerCase();
  const top = opp.id === topSeed(run)?.id;
  const intro = pick(rng, [
    `${o.name} next, in the ${round}.`,
    `It's ${o.name} in the ${round}.`,
    `Next up, ${o.name}, in the ${round}.`,
  ]);
  const { form } = matchLevel(state, run, opp);
  const word = formWord(form);
  // The card has their style, level and game as labels: Joe says what they mean.
  const specialty = isTourEvent(e) ? tourPlayer(opp.id)?.specialty : undefined;
  const scout = scoutTalk(rng, o.style, opp.level, specialty, e);
  const about =
    word && form > 0
      ? `${scout} And they're ${word} this week, so make them earn it.`
      : word
        ? `${scout} They've looked ${word} lately, mind. Get on top of them early.`
        : scout;
  const [w, l] = state.h2h[opp.id] ?? [0, 0];
  const history = isRival(state, opp.id)
    ? `And it's your rival: they've beaten you ${l} time${l === 1 ? '' : 's'} to your ${w}. Not today.`
    : w + l >= 2
      ? w > l
        ? `You've had the better of them before, ${w}-${l}, and they'll remember it.`
        : w < l
          ? `They lead you ${l}-${w}, mind. Time to start evening that up.`
          : `You're ${w}-${l} with them. Somebody's going ahead today.`
      : '';
  const seed1 = top ? 'Top seed, too. This is the one.' : '';
  return [[won, stat].filter(Boolean).join(' '), [intro, about, history, seed1].filter(Boolean).join(' ')];
}

/** Titles won in a row, counting back from the most recent event. */
export function titleStreak(log: CareerState['log']): number {
  let n = 0;
  for (let i = log.length - 1; i >= 0 && log[i]!.champion; i--) n++;
  return n;
}

/** Events in a row where Joe's target was missed. */
export function missStreak(log: CareerState['log']): number {
  let n = 0;
  for (let i = log.length - 1; i >= 0 && log[i]!.reached < log[i]!.target && !log[i]!.champion; i--) n++;
  return n;
}

/** Titles in your last few events. */
const recentTitles = (log: CareerState['log'], n = 5): number =>
  log.slice(-n).filter((l) => l.champion).length;

/** Who knocked you out, and how: for Joe's verdict. */
export interface Exit {
  /** The player who beat you. */
  by: string;
  /** They were the top seed. */
  topSeed?: boolean;
}

/**
 * Joe's verdict on the whole event. He judges the result against his target, but he remembers
 * what came before: a run of titles buys you a bad week, and a rival or the top seed is a fair
 * excuse. `before` is the career before this event was logged.
 */
export function debrief(
  before: CareerState,
  e: CareerEvent,
  reached: number,
  target: number,
  champion: boolean,
  seed: number,
  stat?: string,
  exit?: Exit,
  money?: string,
): string[] {
  const rng = new Rng(seed + before.log.length * 131);
  const diff = reached - target;
  const streak = titleStreak(before.log);
  const recent = recentTitles(before.log);
  const misses = missStreak(before.log);
  const defending = (before.best[e.id] ?? 0) >= rounds(e);
  const o = exit && opponent(exit.by);
  const rival = !!exit && isRival(before, exit.by);
  const [w, l] = (exit && before.h2h[exit.by]) || [0, 0];

  let verdict: string;
  if (champion && e.field) {
    verdict = pick(rng, [
      `Last ${leftAfter(e, reached)}! Four wins out of a field of ${drawSize(e)}. You did it, kid.`,
      "That's the card. All that grinding on the Challenge Tour, and it comes down to a week like this. Well played.",
      `Through! ${drawSize(e)} went in and you're one of ${leftAfter(e, reached)} who came out with something. Ring your mother.`,
    ]);
  } else if (champion) {
    verdict =
      streak >= 2
        ? pick(rng, [
            `That's ${streak + 1} titles in a row. I've stopped being surprised, and I've started enjoying it.`,
            `${streak + 1} on the bounce. They're going to start drawing lots to avoid you.`,
            `Another one. ${streak + 1} straight. I'm running out of shelf space for you, kid.`,
          ])
        : defending
          ? pick(rng, [
              `Defended it. Winning a title once is one thing. Winning it again is a player.`,
              `Still the champion of the ${e.title}. Everyone came for you and nobody got you.`,
            ])
          : misses >= 2
            ? pick(rng, [
                "Champion! And after the few weeks we've had. I knew it was in there.",
                "Now that's how you end a slump. Champion. I'm not going to say I was worried. I was worried.",
              ])
            : pick(rng, [
                `Champion! The ${e.title} is yours. I told you there was something there.`,
                'You only went and won it! Drinks are on me. Well, one drink.',
                `The ${e.title}, won. Ring your mother, kid.`,
                "Champion. I didn't sit down for the whole final, and my knees aren't what they were.",
                "You won it. Every match. That's not luck, that's a player.",
              ]);
  } else if (diff > 0) {
    verdict = pick(rng, [
      'Better than I asked for. Much better.',
      "That's beyond what I wanted. Phone's going to ring.",
      "I'd have taken that before we set off. I'd have bitten your hand off for it.",
      "More than I asked for. Don't tell anyone I said so, they'll want a bigger fee.",
    ]);
  } else if (diff === 0) {
    verdict = pick(rng, [
      "That's what I asked for. Solid.",
      'Target met. No complaints from me.',
      'Did the job. Exactly the job, mind. Next time, a bit more.',
      "That's the bar, and you cleared it. Good.",
    ]);
  } else if (streak >= 2) {
    // A run of titles: losing one is not a crisis.
    verdict = pick(rng, [
      `Ah well. ${streak} titles on the bounce had to end somewhere.`,
      `Can't win them all, though you've had a good go at it. ${streak} in a row before this one.`,
      "Didn't win it. First time in a while I've had to say that. Don't make a habit of it.",
    ]);
  } else if (recent >= 2 || before.confidence >= 75) {
    verdict = pick(rng, [
      "Not your week. One bad event doesn't undo what you've been doing.",
      'Off day. It happens to everyone. Even me, back when I could see the pockets.',
      "Short of what I wanted, but I'm not worried about you. Not yet.",
    ]);
  } else if (exit?.topSeed || rival) {
    verdict = rival
      ? pick(rng, [
          `${o!.name} again. That one's getting personal, isn't it?`,
          `Beaten by ${o!.name}. Again. We need to work out what they're doing to you.`,
        ])
      : pick(rng, [
          `Lost to the top seed. No shame in that, but I want you beating them, not losing well.`,
          `${o!.name} is the top seed for a reason. Next time, though.`,
        ]);
  } else if (diff === -1) {
    verdict = pick(rng, [
      'Not quite what I wanted, but not the end of the world.',
      'Close. Not close enough, but close.',
      'One match short. That one match is the whole game, kid.',
      "Nearly. I don't get paid for nearly, and neither do you.",
    ]);
  } else if (misses >= 2) {
    verdict = pick(rng, [
      `That's ${misses + 1} in a row now where you've come up short. Something needs to change.`,
      `${misses + 1} events, ${misses + 1} times under target. I'm not angry. I'm thinking.`,
    ]);
  } else {
    verdict = pick(rng, [
      'That was poor, kid, and you know it.',
      "I stuck my neck out for that booking. Let's not do that again.",
      "Not good enough. You're better than that, which is what annoys me.",
      "We'll put that one down to experience. Painful experience.",
    ]);
  }

  const lost = exit && o ? roundName(e, reached).toLowerCase() : '';
  // Byes aren't wins: count from the round you came in at.
  const wins = reached - (before.run?.start ?? 0);
  const how = champion
    ? ''
    : !o
      ? wins === 0
        ? 'Out in the first match.'
        : `You won ${wins === 1 ? 'a match' : `${wins} matches`} before going out.`
      : wins === 0
        ? pick(rng, [`${o.name} put you out in the ${lost}.`, `Out in the ${lost}, to ${o.name}.`])
        : pick(rng, [
            `You won ${wins === 1 ? 'one match' : `${wins} matches`}, then ${o.name} had you in the ${lost}.`,
            `${wins === 1 ? 'One win' : `${wins} wins`}, then out to ${o.name} in the ${lost}.`,
          ]);
  const record =
    !champion && o && !rival && w + l >= 2
      ? [
          l + 1 > w
            ? `That's ${l + 1} times ${o.name}'s beaten you now. ${l + 1 >= 3 ? 'Starting to look like a habit.' : ''}`.trim()
            : `You're still ${w}-${l + 1} against ${o.name}, mind. You know you can beat them.`,
        ]
      : [];
  const closer =
    champion || diff >= 0 || rng.next() < 0.4
      ? []
      : [
          pick(rng, [
            'Get on the practice table this week.',
            "Sleep on it. Then forget it. That's the trick.",
            "Have a look at your training. There's something in there for this.",
            "We go again next week. That's the good thing about this game.",
          ]),
        ];
  // Told the way he'd tell it: what happened and what he makes of it, then the detail, then the
  // money and what comes next. Each paragraph reads on from the last.
  const para = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' ');
  return [para([how, verdict]), para([...record, stat]), para([money, ...closer])].filter(
    (p) => p.length > 0,
  );
}

/** A short comment on how you played, from the last match's figures. */
export function statLine(won: boolean, f: MatchFigures, bestAt?: string): string {
  // Carom games have no pockets: a run is counted in points, and nobody pots anything.
  const big = f.carom ? (f.game === 'three-cushion' ? 4 : 25) : 50;
  // A new personal best: said once, here, rather than again in Joe's book of feats.
  if (bestAt)
    return f.best >= big
      ? `That ${f.best} ${f.word} was the real deal, and your best yet at ${bestAt}.`
      : `And a ${f.best} ${f.word}: your best yet at ${bestAt}.`;
  if (f.best >= big) return `That ${f.best} ${f.word} was the real deal.`;
  if (f.potPct !== null && f.potPct >= 75) return `Potting ${f.potPct}%. Lovely.`;
  if (f.fouls >= 4) return `${f.fouls} fouls, though. You can't give tables away like that.`;
  if (!won && f.potPct !== null && f.potPct < 50) return `Only ${f.potPct}% potting. We'll fix that.`;
  if (!won && f.carom && f.best <= 1) return 'Never got a run going. These carom games take time.';
  return '';
}

// ---------------------------------------------------------------------------------------------
// Bookings

/**
 * The event Joe has lined up next: something you haven't won at the highest tier open to you (or
 * a lower one), in a different game from the last one where he can, so you play everything.
 */
export function booking(state: CareerState, seed: number): CareerEvent | null {
  // He can only book what's on this week, and what you can afford once he's paid the travel.
  const open = weekEvents(state).filter((e) => eligibility(state, e, true).ok);
  if (!open.length) return null;
  const top = Math.max(...open.map((e) => e.tier));
  const unwon = open.filter((e) => (state.best[e.id] ?? 0) < rounds(e));
  // Confidence buys a booking at the top tier; doubt keeps you a tier lower.
  const tier = state.confidence < 30 && top > 0 ? top - 1 : top;
  let pool = unwon.filter((e) => e.tier === tier);
  if (!pool.length) pool = open.filter((e) => e.tier === tier);
  if (!pool.length) pool = unwon.filter((e) => e.tier <= top);
  if (!pool.length) pool = open.filter((e) => e.tier === top);
  const last = state.log.at(-1);
  const lastGame = last && careerEvent(last.event)?.game;
  const fresh = pool.filter((e) => e.game !== lastGame);
  const rng = new Rng(seed + state.log.length * 7919);
  return pick(rng, fresh.length ? fresh : pool);
}

/** Joe's pitch for a booking. */
export function bookingPitch(state: CareerState, e: CareerEvent, seed: number): string {
  const rng = new Rng(seed + state.log.length);
  if (isTourEvent(e) && e.kind !== 'qschool') {
    const r = rankOf(state, e.kind === 'challenge' ? challengeKey(e.tour) : e.tour);
    const where = r
      ? ` You're ${ordinal(r)} on the ${e.kind === 'challenge' ? 'Challenge Tour' : 'ranking'}.`
      : '';
    return pick(rng, [
      `The ${e.title} is on this week.${where} Want it?`,
      `${e.title} this week. ${gameName(e)[0]!.toUpperCase()}${gameName(e).slice(1)}.${where}`,
    ]);
  }
  if (isTourEvent(e) && e.kind === 'qschool')
    return `Q-School's on: the ${e.title}, ${drawSize(e)} players. Make the last ${leftAfter(e, rounds(e))} and you've got a ${tourDef(e.tour).name} card. That's the whole job.`;
  if (isTourEvent(e) && wildcard(state, e))
    return `A wildcard: someone's pulled out of the ${e.title}, and the place is yours. No card needed. Main tour, kid.`;
  if (!state.log.length)
    return `First booking: the ${e.title}. ${gameName(e)[0]!.toUpperCase()}${gameName(e).slice(1)}. Let's see what you've got.`;
  return pick(rng, [
    `I've got you a spot in the ${e.title}. ${gameName(e)[0]!.toUpperCase()}${gameName(e).slice(1)} this time.`,
    `${gameName(e)[0]!.toUpperCase()}${gameName(e).slice(1)} next. The ${e.title}. Interested?`,
    `The ${e.title} has a space. It's ${gameName(e)}, and it's yours if you want it.`,
  ]);
}

// ---------------------------------------------------------------------------------------------
// Messages

const message = (id: string, subject: string, body: string): CareerMessage => ({
  id,
  from: AGENT.name,
  subject,
  body,
  read: false,
});

const hasMessage = (s: CareerState, id: string) => s.inbox.some((m) => m.id === id);

/** Adds a message once (by id), newest first. */
function send(s: CareerState, m: CareerMessage): CareerState {
  return hasMessage(s, m.id) ? s : { ...s, inbox: [m, ...s.inbox] };
}

/** The intro has been seen: Joe's welcome lands in the inbox. */
export function finishIntro(state: CareerState): CareerState {
  return send(
    { ...state, introSeen: true },
    message(
      'welcome',
      'The deal',
      "Here's how it works. I find the events, you play them. Before each one I'll tell you what I expect. " +
        "Beat it and I'll find you better ones. I take care of the phone calls; you take care of the balls. " +
        "Check in here: this is where I'll tell you when someone wants you.",
    ),
  );
}

export const unread = (s: CareerState): number => s.inbox.filter((m) => !m.read).length;

export const markRead = (s: CareerState, id: string): CareerState => ({
  ...s,
  inbox: s.inbox.map((m) => (m.id === id ? { ...m, read: true } : m)),
});

// ---------------------------------------------------------------------------------------------
// Actions

/** Enters an event with Joe's target and pre-event talk. */
export function enterEvent(state: CareerState, e: CareerEvent, seed: number, booked = false): CareerState {
  // Tour events have their own draw: the ranking decides who plays, and the seeds skip qualifying.
  const base = isTourEvent(e) ? enterDraw(e, drawFor(state, e, seed, true), seed) : enter(e, seed);
  const target = targetFor(state, e, base.start ?? 0);
  const c = cost(state, e, booked);
  const covered = joeCovers(e, booked);
  const paid =
    c.total === 0
      ? covered && c.fee === 0 && e.tier > 0
        ? "I've sorted the entry and the travel. Don't make me regret it."
        : ''
      : covered
        ? `Entry: £${c.total}. I've paid the travel.`
        : isTourEvent(e)
          ? `Entry £${c.fee}, travel and hotel £${c.travel}. You're a pro now: you pay your own way.`
          : `Entry and travel: £${c.total}.`;
  const talk = [...preTalk(state, e, target, seed, base), ...(paid ? [paid] : [])];
  const why = targetReasons(state, e, target, base.start ?? 0);
  const run = { ...base, target, talk, why, booked };
  return { ...pay(state, e, booked), run };
}

/** A week off: rest, train, and the calendar moves on. */
export function restWeek(state: CareerState): CareerState {
  if (state.run?.status === 'playing') return state;
  return endWeek({ ...state, trainingReady: true }, null);
}

/**
 * The week is over: every tour plays out its events (all but the one you played), cards are
 * decided at the end of the season, and on to the next week, with a season review when the season
 * ends.
 */
function endWeek(s0: CareerState, played: string | null): CareerState {
  const season = s0.season;
  let s = playTourWeek(s0, season, s0.week, played);
  if (s.week >= WEEKS) {
    const t = endTourSeason(s, season);
    s = t.state;
    for (const n of t.news) s = send(s, message(n.id, n.subject, n.body));
  }
  if (canSpecialise(s) && !s.tours.length)
    s = send(
      s,
      message(
        'specialise',
        'Time to choose',
        "You've outgrown the club tables, kid. It's time to pick a path: one tour, or two if you're greedy. " +
          'Snooker, American pool, blackball, billiards or pyramid. Each has a Challenge Tour, a Q-School and a ' +
          "tour card at the end of it. Have a look on the Tours tab. Until you choose, I'll keep finding you whatever's going.",
      ),
    );
  // The week's living costs.
  const living = livingCost(s);
  const had = s.money;
  s = spendMoney(s, living);
  if (living && had >= living * 3 && s.money < living * 3)
    s = send(
      s,
      message(
        `skint-${s.season}-${s.week}`,
        'Money',
        `You're down to £${s.money}, kid, and it costs you £${living} a week just to live. ` +
          "Enter events you can win, take my bookings where I'm paying the travel, and don't buy anything shiny.",
      ),
    );
  if (s.week % CHECKIN_WEEKS === 0 && s.week < WEEKS) s = send(s, checkIn(s));
  if (s.week === QSCHOOL_WEEK - 1)
    for (const m of s.tours)
      if (!hasCard(s, m.tour)) s = send(s, qschoolPreview({ ...s, week: QSCHOOL_WEEK }, m.tour));
  const { state, seasonOver } = nextWeek(s);
  let out = state;
  // A new season: the tours want their membership.
  if (seasonOver && out.tours.length) {
    const fees = out.tours.map((m) => ({ m, fee: membershipFee(hasCard(out, m.tour)) }));
    const total = fees.reduce((t, f) => t + f.fee, 0);
    out = spendMoney(out, total);
    out = send(
      out,
      message(
        `membership-${out.season}`,
        `Season ${out.season} memberships`,
        `Membership's due for the new season: ` +
          fees
            .map(
              (f) =>
                `£${f.fee} for the ${tourDef(f.m.tour).name}${hasCard(out, f.m.tour) ? ' (card holder)' : ''}`,
            )
            .join(', ') +
          `. I've paid it out of your account: £${total} in all. On tour you'll be paying £${livingCost(out)} a week to live, ` +
          'plus your own travel and hotels, so budget for it.',
      ),
    );
  }
  if (seasonOver) {
    const sum = seasonSummary(state, season);
    const verdict =
      sum.titles >= 2
        ? 'What a season. People know your name now.'
        : sum.titles === 1
          ? 'A title in the bag. That changes things.'
          : sum.met >= sum.events / 2 && sum.events > 0
            ? 'Steady. You did what I asked more often than not.'
            : 'Not the season we wanted. We go again, and we go harder.';
    // The sponsor's bonus, if you earned it.
    const sp = state.sponsor?.season === season ? state.sponsor : null;
    const semis = sp ? semisReached(state, season) : 0;
    const paid = sp && semis >= sp.semis ? sp.bonus : 0;
    if (paid) out = { ...out, money: out.money + paid };
    const sponsorLine = sp
      ? paid
        ? ` ${sp.name} are happy: ${semis} semi-finals, so their £${paid} bonus is in your account.`
        : ` ${sp.name} wanted ${sp.semis} semi-finals and got ${semis}. No bonus this time.`
      : '';
    out = send(
      out,
      message(
        `season-${season}`,
        `Season ${season}: the review`,
        `${verdict} ${sum.events} event${sum.events === 1 ? '' : 's'}, ${sum.titles} title${sum.titles === 1 ? '' : 's'}, ` +
          `£${sum.earned} won after my cut, £${sum.spent} spent on entries, travel and living.${sponsorLine} You've got £${out.money} in the bank. Season ${out.season} starts now: ${WEEKS} weeks, same deal.`,
      ),
    );
  }
  return wildcards(offers(out));
}

/**
 * A wildcard this week: someone has pulled out of a main-tour event and Joe has got you the place.
 * One letter per event, with who pulled out and why.
 */
function wildcards(s: CareerState): CareerState {
  let out = s;
  for (const e of tourWeekEvents(out)) {
    if (!wildcard(out, e) || hasMessage(out, `wildcard-${e.id}`)) continue;
    const rng = new Rng(out.seed + e.week * 131 + e.season * 977 + e.tour.length);
    const pros = ranking(out, e.tour)
      .filter((x) => x.id !== YOU)
      .slice(4, 24);
    const out1 = pros.length ? pick(rng, pros).id : tourField(e.tour)[8]?.id;
    if (!out1) continue;
    const who = opponent(out1).name;
    const why = pick(rng, [
      'with a bad back',
      "with a wrist that won't behave",
      'for a family wedding',
      'with the flu',
      'after a row with the organisers',
      'with their cue in pieces after the airport',
    ]);
    out = send(
      out,
      message(
        `wildcard-${e.id}`,
        `Wildcard: the ${e.title}`,
        `${who} has pulled out of the ${e.title} ${why}, and I've talked them into giving you the place. ` +
          `It's ${/^[AEIOU]/.test(tourDef(e.tour).name) ? 'an' : 'a'} ${tourDef(e.tour).name} event: ranking money, proper players, and you don't need a card for it. ` +
          "The entry's waived, you pay your travel. It's on the Calendar this week instead of the Challenge event, " +
          'if you want it. I would.',
      ),
    );
  }
  return out;
}

/** Joe's offers, when you've earned them: a sponsor each season, and a nickname once. */
function offers(s: CareerState): CareerState {
  let out = s;
  if (sponsorable(out) && out.sponsor?.season !== out.season) {
    const offer = sponsorOffer(out);
    out = send(out, {
      ...message(
        `sponsor-${out.season}`,
        `${offer.name} want to sponsor you`,
        `${offer.name} have been on the phone. They'll pay £${offer.retainer} up front to put their name on your ` +
          `shirt for season ${offer.season}, and £${offer.bonus} more if you reach ${offer.semis} semi-finals or better. ` +
          "I'd take it, kid. Money's money.",
      ),
      action: { kind: 'sponsor', offer },
    });
  }
  if (nicknameEarned(out) && !out.nickname)
    out = send(out, {
      ...message(
        'nickname',
        'Every player needs a name',
        "The papers have started calling you all sorts. Let's pick one before they pick it for you. What'll it be?",
      ),
      action: { kind: 'nickname', choices: nicknameChoices(out) },
    });
  // Your game changes, and so does what they call you: once a season, if the name no longer fits.
  else if (
    out.nickname &&
    !nicknameFits(out, out.nickname) &&
    !out.inbox.some((m) => m.id === `nickname-${out.season}`)
  )
    out = send(out, {
      ...message(
        `nickname-${out.season}`,
        "They're calling you something new",
        `"${out.nickname}" doesn't really fit any more, kid. Your game's changed, and the papers have noticed. ` +
          'Keep it if you like it, or take one of these.',
      ),
      action: { kind: 'nickname', choices: nicknameChoices(out) },
    });
  return out;
}

/** Letters for the things worth a letter: streaks, milestones, revenge, a slump, the bank balance. */
function milestones(
  before: CareerState,
  s0: CareerState,
  e: CareerEvent,
  won: boolean,
  oppId: string,
  champion: boolean,
): CareerState {
  let s = s0;
  const n = s.log.length;
  const streak = titleStreak(s.log);
  if (champion && (streak === 3 || streak === 5 || (streak >= 10 && streak % 5 === 0)))
    s = send(
      s,
      message(
        `streak-${n}`,
        `${streak} in a row`,
        streak === 3
          ? `Three titles on the trot. I've been doing this forty years and I can count on my fingers the players ` +
              "who've done that this early. Don't change a thing. Not your cue, not your socks, nothing."
          : streak === 5
            ? 'Five straight. People have started ringing me to ask who you are, and then ringing back to ask ' +
              'what you eat for breakfast. I tell them nothing. Keep them guessing.'
            : `${streak} in a row. I've run out of things to say, kid, and I always have something to say.`,
      ),
    );
  const titles = s.log.filter((l) => l.champion).length;
  if (champion && [5, 10, 25, 50, 100].includes(titles))
    s = send(
      s,
      message(
        `titles-${titles}`,
        `Title number ${titles}`,
        {
          5: "Five titles. That's a proper cabinet now. When I first saw you play I'd have settled for one.",
          10: "Ten titles. Double figures. Players I managed for twenty years never got there. I won't name names.",
          25: "Twenty-five. I had a frame made for the first one. I'm going to need a bigger wall.",
          50: 'Fifty titles, kid. Fifty. I want you to stop and look at that number for a minute before we go again.',
          100: "A hundred. I don't know what to say. Actually I do: thank you for letting an old man come along.",
        }[titles]!,
      ),
    );
  // A first title in a game: Joe wants you good at everything.
  const game = e.game;
  const gameTitles = s.log.filter((l) => l.champion && careerEvent(l.event)?.game === game).length;
  if (champion && gameTitles === 1 && titles > 1)
    s = send(
      s,
      message(
        `game-${game}`,
        `Your first ${gameName(e)} title`,
        `First ${gameName(e)} title. ${pick(new Rng(n * 17), [
          "That's another string to your bow. The more games you can win, the more I can book you into.",
          "Not everyone can switch between games like that. It's going to serve you well.",
          'Put that one next to the others. A different game, the same result. I like that.',
        ])}`,
      ),
    );
  // Revenge on a rival.
  const [w0, l0] = before.h2h[oppId] ?? [0, 0];
  if (won && isRival(before, oppId) && l0 > w0)
    s = send(
      s,
      message(
        `revenge-${oppId}-${w0 + 1}`,
        `${opponent(oppId).name}, beaten`,
        `You finally got ${opponent(oppId).name}. I watched their face when the last ball went down. ` +
          (w0 + 1 < l0
            ? `It's ${w0 + 1}-${l0} now. Still behind, but they'll be thinking about you on the drive home.`
            : `It's ${w0 + 1}-${l0}: level. One win doesn't settle a rivalry, mind. Get clear of them.`),
      ),
    );
  // A slump: three events under target in a row.
  if (missStreak(s.log) === 3 && missStreak(before.log) === 2)
    s = send(
      s,
      message(
        `slump-${n}`,
        'A word',
        "Three in a row now under what I asked for. I'm not going to shout. Everyone has a stretch like this. " +
          "Here's what we do: practise the boring shots, sleep properly, and go into the next one thinking about one " +
          "match, not the whole event. You'll come out of it. They always do, the good ones.",
      ),
    );
  // The bank balance.
  for (const m of [1000, 5000, 10000, 25000, 50000, 100000])
    if (before.money < m && s.money >= m)
      s = send(
        s,
        message(
          `bank-${m}`,
          `£${m.toLocaleString('en-GB')} in the bank`,
          m <= 1000
            ? "You've got a grand in the bank. First thing: don't spend it. Second thing: maybe a new pair of shoes. Those ones squeak."
            : m <= 10000
              ? `£${m.toLocaleString('en-GB')} in the bank. You can play for a living now. Not many can say that.`
              : `£${m.toLocaleString('en-GB')}. My accountant has started being nice to me, so thank you for that.`,
        ),
      );
  return s;
}

/** How often Joe writes, in weeks, whatever's happened. */
export const CHECKIN_WEEKS = 4;

/** Stories from forty years in the game, told one at a time. */
const STORIES = [
  'Did I ever tell you about the time I drove a player to Blackpool and he forgot his cue? Played with a house ' +
    'cue, warped like a banana. Won the whole thing. Never let him forget it.',
  "I used to play, you know. Not well. I had a decent safety game and the nerve of a mouse. That's why I'm on " +
    "the phone and you're on the table.",
  'The best player I ever saw never turned pro. Worked in a bakery. Said the hours suited him. Some people just ' +
    "don't want it. You do. That's half the battle.",
  "An old pro told me once: the table doesn't know who you are. It doesn't care about your ranking. Every rack, " +
    "it's just balls on cloth. I think about that a lot.",
  'My first player bought me a watch when he won his first title. It stopped in 1994. I still wear it.',
  'People ask me what makes a champion. Honestly? The ones who practise the shots they hate. Long reds, ' +
    'rest shots, thin cuts. Nobody watches you practise. Everybody watches you miss.',
  'I once booked a player into the wrong event. Turned up for nine-ball, it was a billiards handicap. He played ' +
    "it anyway and came third. That's the spirit I like.",
  'Had a call from an old friend at one of the halls. Asked how my new player was doing. I said "ask me in a ' +
    'year". He laughed. I wasn\'t joking.',
  "Fish and chips before a match, never after. That's my one rule. I won't explain it. It works.",
  "When I started, you couldn't get a game on television unless you were somebody. Now everyone's filming " +
    "everything. Smile when you pot the winner. You never know who's watching.",
  'My wife says I talk about you more than I talk about the grandchildren. I told her the grandchildren ' +
    "don't pay my commission. She didn't laugh.",
  'Nerves are just your body telling you it matters. The day you stop getting them is the day to pack it in.',
];

/** Before Q-School week: where you stand on a tour without a card, and what Q-School is. */
function qschoolPreview(s: CareerState, tour: TourId): CareerMessage {
  const name = tourDef(tour).name;
  const id = `qschool-preview-${tour}-${s.season}`;
  const r = rankOf(s, challengeKey(tour)) ?? 999;
  const body = cardSecured(s, tour)
    ? `The Challenge Tour's done for the season and you finished ${ordinal(r)}. Top ${CHALLENGE_CARDS} get a card, so you're ` +
      `on the ${name} from next season. You don't need Q-School: let the others fight over it. Rest up, or play the week ` +
      "on another tour if you've got one."
    : `Q-School next week. Here's how it works, because it matters. Anyone without a card can enter, and they all do: ` +
      `it's a ${QSCHOOL_FIELD}-player knockout with no prize money, and everyone who reaches the last ${QSCHOOL_CARDS} gets a ` +
      `${name} card for ${CARD_SEASONS} seasons. There's no final. Win four matches and you're through. ` +
      (qschoolFree(s, tour)
        ? `You finished ${ordinal(r)} on the Challenge Tour, top ${QSCHOOL_PLACES}, so your place is free.`
        : `You finished ${ordinal(r)} on the Challenge Tour. The top ${QSCHOOL_PLACES} get in free, so you'll pay the entry. Worth every penny.`) +
      " Miss out and it's another season on the Challenge Tour.";
  return message(id, cardSecured(s, tour) ? `${name}: card won` : `${name}: Q-School next week`, body);
}

/** Joe's regular letter: how the last few weeks went, a story, and what's next. */
function checkIn(s: CareerState): CareerMessage {
  const rng = new Rng(s.seed + s.season * 101 + s.week * 7);
  const since = s.log.filter((l) => l.season === s.season && (l.week ?? 0) > s.week - CHECKIN_WEEKS);
  const titles = since.filter((l) => l.champion).length;
  const met = since.filter((l) => l.champion || l.reached >= l.target).length;
  const earned = since.reduce((t, l) => t + (l.prize ?? 0), 0);
  const greeting = pick(rng, ['Kid,', 'Right then.', 'A quick one from me.', "It's Joe. Who else."]);
  const form = !since.length
    ? pick(rng, [
        "Quiet few weeks. Rest is good, but don't let the cue get cold.",
        "Nothing played since I last wrote. That's fine, but the tables won't wait forever.",
      ])
    : titles >= 2
      ? `${titles} titles from ${since.length} event${since.length === 1 ? '' : 's'} since I last wrote. I've had the best month I've had in years, and I didn't pot a ball.`
      : titles === 1
        ? `A title in the last few weeks, and ${met} of ${since.length} event${since.length === 1 ? '' : 's'} where you hit my target. Good going.`
        : met >= since.length / 2
          ? `${met} of ${since.length} event${since.length === 1 ? '' : 's'} on target since I last wrote. No trophy, but steady. The trophies come.`
          : `${since.length} event${since.length === 1 ? '' : 's'}, ${met} on target. Not the stretch we wanted. We'll turn it round.`;
  const money = earned > 0 ? [`£${earned} in your pocket from those, after my bit.`] : [];
  // A story, in order, so he doesn't tell the same one twice for a long while.
  const told = s.inbox.filter((m) => m.id.startsWith('checkin-')).length;
  const story = STORIES[(told + (s.seed % STORIES.length)) % STORIES.length]!;
  const extra = s.trainingReady ? ["There's a training session waiting for you, by the way. Use it."] : [];
  const sign = pick(rng, [
    'Chalk up.',
    'Keep potting.',
    'Speak soon.',
    "Don't do anything I wouldn't.",
    'Joe.',
  ]);
  return message(
    `checkin-${s.season}-${s.week}`,
    pick(rng, [
      'Checking in',
      'How we are doing',
      'A few words',
      'From the office',
      'Week ' + s.week + ' notes',
    ]),
    [greeting, form, ...money, story, `Next: ${nextGoal(s)}`, ...extra, sign].join(' '),
  );
}

/** Signs the sponsor offered in a message. */
export function acceptSponsor(s: CareerState, id: string): CareerState {
  const m = s.inbox.find((x) => x.id === id);
  if (!m || m.done || m.action?.kind !== 'sponsor' || m.action.offer.season !== s.season) return s;
  return markDone(signSponsor(s, m.action.offer), id);
}

/** Takes the nickname picked in a message. */
export function pickNickname(s: CareerState, id: string, name: string): CareerState {
  const m = s.inbox.find((x) => x.id === id);
  if (!m || m.done || m.action?.kind !== 'nickname' || !m.action.choices.includes(name)) return s;
  return markDone(chooseNickname(s, name), id);
}

/** Turns an offer down. */
export const declineOffer = (s: CareerState, id: string): CareerState => markDone(s, id);

const markDone = (s: CareerState, id: string): CareerState => ({
  ...s,
  inbox: s.inbox.map((m) => (m.id === id ? { ...m, done: true, read: true } : m)),
});

/** How you played the match: fed to Joe's comments. */
export interface MatchFigures {
  /** Pots made, as a percentage of attempts; null when there was nothing to pot (carom games). */
  potPct: number | null;
  best: number;
  word: string;
  fouls: number;
  game?: MatchGame;
  /** A carom game: no pockets. */
  carom?: boolean;
  /** Every visit's points or pots, for Joe's records (feats.ts). */
  breaks?: number[];
  /** Racks cleared in one visit, and those from the very first ball. */
  clearances?: number;
  totalClearances?: number;
  /** Racks or frames won with the opponent scoring nothing. */
  whitewashes?: number;
}

/**
 * Records your match (into the bracket) and lets Joe react: between rounds he previews the next
 * opponent; at the end of the event he gives his verdict, moves his confidence, logs the event and
 * sends any news (a first title, a new venue, a rival beaten, a talk about form).
 */
export function playMatch(
  state: CareerState,
  won: boolean,
  seed: number,
  figures?: MatchFigures,
  play?: MatchPlay,
): CareerState {
  const before = state;
  const run0 = state.run;
  if (!run0 || run0.status !== 'playing') return state;
  const e = careerEvent(run0.event)!;
  const opp = nextOpponent(run0)!;
  let s = recordMatch(state, won, seed);
  const run = s.run!;
  const champion = run.status === 'won';
  s = develop(s, e.game, won, champion, play ?? { xp: {}, deciders: 0 });
  let stat = figures ? statLine(won, figures) : '';
  // Breaks, clearances, whitewashes and winning runs: Joe keeps the book.
  let featLines: string[] = [];
  if (figures) {
    const fx = recordFeats(featsOf(s.feats), {
      game: e.game,
      name: gameName(e),
      ...(e.reds ? { reds: e.reds } : {}),
      won,
      breaks: figures.breaks ?? (figures.best ? [figures.best] : []),
      clearances: figures.clearances ?? 0,
      totals: figures.totalClearances ?? 0,
      whitewashes: figures.whitewashes ?? 0,
      careerWins: careerRecord(s).won,
    });
    s = { ...s, feats: fx.feats };
    for (const n of fx.news) s = send(s, message(n.id, n.subject, n.body));
    featLines = fx.lines;
    // A new best break is the stat worth talking about: one sentence, not the same news twice.
    if (fx.best && fx.best.score === figures.best) {
      stat = statLine(won, figures, gameName(e));
      featLines = featLines.filter((l) => l !== fx.best!.line);
    }
  }
  // What he makes of how you played, in the same breath as the result.
  const told = [stat, ...featLines].filter(Boolean).join(' ');
  if (run.status === 'playing') return { ...s, run: { ...run, talk: betweenRounds(s, seed, told) } };

  s = { ...s, player: rust(s.player, e.game), trainingReady: true };
  const reached0 = run.status === 'won' ? rounds(e) : run.round;
  // Byes aren't wins: a seed who loses their first match goes home with nothing.
  const money = winnings(s, e, reached0, reached0 - (run.start ?? 0));
  const reached = champion ? rounds(e) : run.round;
  const target = run0.target ?? targetFor(before, e);
  // A run of titles buys a bad week: he won't lose much faith over one miss.
  const delta = confidenceDelta(reached, target, champion);
  const forgiven = !champion && titleStreak(before.log) >= 2 ? Math.max(delta, -2) : delta;
  const confidence = Math.max(0, Math.min(100, s.confidence + forgiven));
  s = {
    ...s,
    confidence,
    money: s.money + money.net,
    log: [
      ...s.log,
      // Getting through a draw with no final (Q-School) isn't a title.
      {
        event: e.id,
        reached,
        target,
        champion: champion && !e.field,
        season: s.season,
        week: s.week,
        prize: money.net,
      },
    ],
    run: {
      ...run,
      debrief: debrief(
        before,
        e,
        reached,
        target,
        champion,
        seed,
        told,
        { by: opp.id, topSeed: !!before.run && opp.id === topSeed(before.run)?.id },
        money.gross
          ? `£${money.gross} in prize money. My cut's £${money.cut}, so £${money.net} for you.`
          : undefined,
      ),
    },
  };

  if (topTier(s) > topTier(before))
    s = send(
      s,
      message(
        `ceiling-${topTier(s)}`,
        'Better players, better practice',
        `Moving up means playing better players, and you learn faster against them. Your ceiling has risen to ` +
          `${ceilingFor(topTier(s))}: every skill can go that high now.`,
      ),
    );
  if (champion && !e.field && !before.log.some((l) => l.champion))
    s = send(
      s,
      message(
        'first-title',
        'Your first title',
        `The ${e.title}. Your first trophy. Put it somewhere you can see it, kid, because it won't be the last. ` +
          "Now let's get you somewhere harder.",
      ),
    );
  // Venues that this result opened.
  for (const v of VENUES)
    if (!tierOpen(before, v.tier) && tierOpen(s, v.tier))
      s = send(
        s,
        message(
          `venue-${v.id}`,
          `${v.name} rang`,
          `${v.name} rang this morning. They've heard about you. You're welcome there now: ` +
            `${EVENTS.filter((x) => x.venue === v.id)
              .map((x) => x.title)
              .join(', ')}. Bigger players, longer matches.`,
        ),
      );
  // Beaten by the same player again and they become your rival: Joe names them, once.
  if (
    !won &&
    isRival(s, opp.id) &&
    !isRival(before, opp.id) &&
    !s.inbox.some((m) => m.id === `nemesis-${opp.id}`)
  ) {
    const [w, l] = s.h2h[opp.id] ?? [0, 0];
    const times = l === 2 ? 'twice' : `${l} times`;
    s = send(
      s,
      message(
        `nemesis-${opp.id}`,
        `${opponent(opp.id).name} has your number`,
        `That's ${times} ${opponent(opp.id).name} has beaten you${w ? `, against your ${w}` : ''}. ${opponent(opp.id).style}, and they know it gets to you. ` +
          "They're your rival now, and one win won't change that. Next time you draw them, I want to see you enjoy it.",
      ),
    );
  }
  // Beating the top seed for the first time: the talk of the venue.
  if (won && before.run && opp.id === topSeed(before.run)?.id && !(before.h2h[opp.id]?.[0] ?? 0))
    s = send(
      s,
      message(
        `beat-${opp.id}`,
        `You beat ${opponent(opp.id).name}`,
        `Everyone at ${venueOf(e).name} is talking about it. ${opponent(opp.id).name} doesn't lose often. ` +
          "Don't let it go to your head: they'll want it back.",
      ),
    );
  s = milestones(before, s, e, won, opp.id, champion);
  if (before.confidence >= 30 && confidence < 30)
    s = send(
      s,
      message(
        `talk-${s.log.length}`,
        'We need to talk',
        "Results haven't been good enough. I'm going to keep you on smaller events for a bit until you find " +
          'your game again. Win where I put you and we go again.',
      ),
    );
  if (before.confidence < 80 && confidence >= 80)
    s = send(
      s,
      message(
        `buzz-${s.log.length}`,
        'People are asking about you',
        "I've had three calls this week about you. Three! Keep this going and I'll be expecting more of you, mind.",
      ),
    );
  // A tour event: the rest of the bracket is played out, everyone's prize money goes to the
  // ranking, and Q-School hands out cards.
  if (isTourEvent(e)) {
    const all = finishYourEvent(run, e, seed + 7);
    s = bankEvent(s, e, all);
    // The bracket shows how the rest of it went, not just your part.
    if (s.run) s = { ...s, run: { ...s.run, winners: all.winners } };
    const q = qschoolResult(s, e, reached);
    s = q.state;
    if (q.news) s = send(s, message(q.news.id, q.news.subject, q.news.body));
    const winner = Object.entries(all.reached).find(([, r]) => r >= rounds(e))?.[0];
    if (winner && !champion && !e.field) {
      const w = opponent(winner).name;
      s = { ...s, run: { ...s.run!, debrief: [...(s.run!.debrief ?? []), `${w} won it in the end.`] } };
    }
  }
  return endWeek(s, run.event);
}

/** What you did in a match, for XP: per-shot XP summed, and deciding racks won. */
export interface MatchPlay {
  xp: Partial<Ratings>;
  deciders: number;
}

export const ceiling = (s: CareerState): number => Math.max(ceilingFor(topTier(s)), tourCeiling(s) ?? 0);

/** XP into your ratings and level, and familiarity with the game, after a career match. */
function develop(
  s: CareerState,
  game: MatchGame,
  won: boolean,
  champion: boolean,
  play: MatchPlay,
): CareerState {
  const m = matchXp(won, play.deciders, champion);
  const xp = sumXp(play.xp, { nerve: m.nerve });
  const a = addXp(playedGame(s.player, game), xp, ceiling(s));
  const l = addLevelXp(a.player, m.level);
  return { ...s, player: l.player, lastGains: { xp, ups: a.ups, levels: l.levels } };
}

/** A training session: XP by stars, and it uses up the session until after the next event. */
export function train(s: CareerState, t: Training, stars: number): CareerState {
  const base = trainingXp(t, stars);
  // A table at home: half as much again.
  const xp = s.upgrades.includes('table')
    ? (Object.fromEntries(
        Object.entries(base).map(([k, v]) => [k, Math.round(v! * 1.5)]),
      ) as Partial<Ratings>)
    : base;
  const a = addXp(s.player, xp, ceiling(s));
  return { ...s, player: a.player, trainingReady: false, lastGains: { xp, ups: a.ups, levels: 0 } };
}

/** Spends a skill point. */
export function spend(s: CareerState, attr: Attr): CareerState {
  return { ...s, player: spendPoint(s.player, attr, ceiling(s)) };
}

/** One line of progress: XP into a skill, a skill rising, or a level gained. */
export interface GainItem {
  label: string;
  /** "+12 XP", "42 → 43", or "a skill point to spend" (empty for a feat). */
  value: string;
  /** A feat is the shot itself: "Plant!", "Escaped the snooker". */
  kind: 'xp' | 'up' | 'level' | 'feat';
}

/** XP gains, rating rises and level-ups, rises first. */
export function gainsItems(g: CareerState['lastGains']): GainItem[] {
  if (!g) return [];
  const items: GainItem[] = ATTRS.filter((a) => (g.xp[a.id] ?? 0) > 0).map((a) => {
    const up = g.ups.find((u) => u.attr === a.id);
    return up
      ? { label: a.label, value: `${up.from} → ${up.to}`, kind: 'up' }
      : { label: a.label, value: `+${g.xp[a.id]} XP`, kind: 'xp' };
  });
  items.sort((a, b) => Number(b.kind === 'up') - Number(a.kind === 'up'));
  if (g.levels)
    items.unshift({
      label: g.levels > 1 ? `${g.levels} levels up` : 'Level up',
      value: g.levels > 1 ? `${g.levels} skill points to spend` : 'a skill point to spend',
      kind: 'level',
    });
  return items;
}

/** XP gains and rating rises, in words: "Vision +12, Cueing 15 → 16". */
export function gainsText(g: CareerState['lastGains']): string {
  return gainsItems(g)
    .map((i) => (i.kind === 'level' ? `${i.label}: ${i.value}` : `${i.label} ${i.value}`))
    .join(' · ');
}

/**
 * One shot's XP in a match that is still going (nothing is banked until the match ends):
 * what the shot added, and any skill the match's XP so far has now taken up a point.
 */
export function shotGains(s: CareerState, before: Partial<Ratings>, after: Partial<Ratings>): GainItem[] {
  const xp: Partial<Ratings> = {};
  for (const a of ATTRS) {
    const d = (after[a.id] ?? 0) - (before[a.id] ?? 0);
    if (d > 0) xp[a.id] = d;
  }
  const was = addXp(s.player, before, ceiling(s)).player.ratings;
  const now = addXp(s.player, after, ceiling(s)).player.ratings;
  const ups = ATTRS.filter((a) => now[a.id] > was[a.id]).map((a) => ({
    attr: a.id,
    from: was[a.id],
    to: now[a.id],
  }));
  return gainsItems({ xp, ups, levels: 0 });
}

/** Your career in numbers, for the profile. */
export function careerRecord(s: CareerState): { won: number; lost: number; titles: number; events: number } {
  let won = 0;
  let lost = 0;
  for (const [w, l] of Object.values(s.h2h)) {
    won += w;
    lost += l;
  }
  return { won, lost, titles: s.log.filter((l) => l.champion).length, events: s.log.length };
}

/** The next thing to aim for, in words. */
export function nextGoal(s: CareerState): string {
  // On tour: a card first, then the majors.
  for (const m of s.tours) {
    const name = tourDef(m.tour).name;
    if (cardSecured(s, m.tour)) continue;
    if (!hasCard(s, m.tour) && s.week === QSCHOOL_WEEK)
      return `Q-School: reach the last ${QSCHOOL_CARDS} of ${QSCHOOL_FIELD} for a ${name} card.`;
    if (!hasCard(s, m.tour))
      return `A ${name} card: top ${CHALLENGE_CARDS} on its Challenge Tour, or the last ${QSCHOOL_CARDS} at Q-School in week 12.`;
  }
  const secured = s.tours.find((m) => cardSecured(s, m.tour));
  if (secured) return `Your ${tourDef(secured.tour).name} card starts next season.`;
  if (s.tours.length) {
    const m = s.tours[0]!;
    const r = rankOf(s, m.tour) ?? 999;
    return r <= MAJOR_FIELD
      ? `Win a major on the ${tourDef(m.tour).name}. You're ${ordinal(r)} in the ranking.`
      : `Top ${MAJOR_FIELD} on the ${tourDef(m.tour).name} ranking for the Masters, and seeded at the Championship (you're ${ordinal(r)}).`;
  }
  if (canSpecialise(s)) return 'Choose your tours on the Tours tab: one, or two.';
  const shut = VENUES.find((v) => !tierOpen(s, v.tier));
  if (shut) {
    const below = VENUES.filter((v) => v.tier === shut.tier - 1).map((v) => v.name);
    return `Win an event at ${below.join(' or ')} to play at ${shut.name}.`;
  }
  const left = EVENTS.filter((e) => (s.best[e.id] ?? 0) < rounds(e));
  return left.length
    ? `Win every event: ${EVENTS.length - left.length} of ${EVENTS.length} so far.`
    : "You've won everything. Legend.";
}
