import type { Turn } from '@cuesports/rules';
import type { GainItem } from '../game/agent';
import { ballArt } from '../render/textures';
import type { MatchGame } from '../game/match';
import { GAME_LOOK } from './game-look';
import { h } from './kit';

/** A run of balls on the scoreboard's rail; `seat` marks a player's own group (8-ball). */
export interface RailSegment {
  balls: { id: string; down: boolean }[];
  seat?: number;
  /** A word before the balls ("open" while the 8-ball table is open). */
  label?: string;
}

/** Points games: points in the frame, the current break, points remaining (snooker), the target. */
export interface BoardFrame {
  points: [number, number];
  break: number;
  remaining: number | null;
  target?: number;
}

/** Snooker ball values, for the points a foul is worth. */
const SNOOKER_VALUE: Record<string, number> = { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 };

/**
 * Snooker: how many snookers the player behind needs, or 0. A foul is worth at least 4, or the
 * value of the ball on once only the colours are left.
 */
export function snookersRequired(
  points: readonly number[],
  remaining: number,
  targets: readonly string[],
): number {
  const deficit = Math.abs((points[0] ?? 0) - (points[1] ?? 0));
  if (deficit <= remaining) return 0;
  const per = Math.max(4, targets.length === 1 ? (SNOOKER_VALUE[targets[0]!] ?? 0) : 0);
  return Math.ceil((deficit - remaining) / per);
}

export type CallChoice = { ball: string; pocket: string } | 'safety' | null;

export interface MatchHudCallbacks {
  onPushOut(on: boolean): void;
  /** The player picked a call by hand (null = go back to calling automatically from the aim). */
  onCall(call: CallChoice): void;
  onDecision(choice: string): void;
  onNextRack(): void;
  /** Match over: set up another. */
  onNewMatch(): void;
  onHome(): void;
  /** Watch the rack or frame just finished, shot by shot. */
  onWatch(): void;
  /** The result sheet's second choice, when it has one (a challenge's Retry). */
  onAlt(): void;
}

/** A result sheet in parts: the result, how each player played, and what you gained. */
export interface ResultDetail {
  /** The score line, shown large. */
  score?: string;
  /** Short lines under the score: a prize unlocked, the rack's last message. */
  notes?: string[];
  quote?: { who: string; text: string };
  /** Each player's figures, one row each. */
  stats?: { title?: string; columns: string[]; rows: { name: string; values: string[] }[] };
  /** Career: XP, skills up and levels. */
  gains?: GainItem[];
  gainsTitle?: string;
  /** The rack in a few words ("Break and run!"), stamped above the title. */
  badge?: string;
  /** The race so far, as pips: `won` is the seat that just took a rack (its pip pops in). */
  race?: { players: readonly string[]; score: readonly number[]; raceTo: number; won: number };
  /** Where the match stands: "Hill-hill", "Edward leads 2–1". */
  situation?: string;
  /** A burst of confetti in ball colours. */
  celebrate?: boolean;
}

/** Confetti colours: the pool balls'. */
const CONFETTI = ['#f6bd16', '#2f7cf6', '#e0352b', '#7c5ce0', '#f07f2e', '#36a64a', '#8b2332', '#ffffff'];

/** The race as two rows of pips, the newest won pip popping in. */
function raceBoard(r: NonNullable<ResultDetail['race']>): HTMLElement {
  // A long race (or a points game) is a number, not a row of pips.
  const pips = r.raceTo >= 2 && r.raceTo <= 11;
  return h(
    'div',
    { className: 'race' },
    ...r.players.slice(0, 2).map((name, seat) => {
      const won = r.score[seat] ?? 0;
      return h(
        'div',
        { className: `race-row${seat === r.won ? ' just' : ''}` },
        h('span', { className: 'race-name' }, name),
        pips
          ? h(
              'span',
              { className: 'pips', ariaLabel: `${won} of ${r.raceTo}` },
              ...Array.from({ length: r.raceTo }, (_, i) =>
                h('span', {
                  className: `pip${i < won ? ' on' : ''}${seat === r.won && i === won - 1 ? ' new' : ''}`,
                }),
              ),
            )
          : '',
        h('span', { className: 'race-score' }, String(won)),
      );
    }),
  );
}

/** One gain as a chip: a level up in gold, a skill up with an arrow, XP plain. */
function gainChip(g: GainItem): HTMLElement {
  return h(
    'span',
    { className: `gain ${g.kind}` },
    h('span', { className: 'gain-label' }, g.label),
    g.value ? h('span', { className: 'gain-value' }, g.value) : '',
  );
}

/** A ball in words: every red is just "red" (the ids red1, red2… are only for the engine). */
export const ballWord = (id: string): string => (/^red\d*$/.test(id) ? 'red' : id);

/** What a snooker player is on, in words. */
export function onLabel(turn: Pick<Turn, 'mustNominate' | 'targets'>): string {
  if (turn.mustNominate) return 'a colour';
  return ballWord(turn.targets[0] ?? '');
}

/** Scoreboard, shot messages and the match sheets (setup, push-out decision, rack result). */
export class MatchHud {
  readonly root = h('div', { className: 'match-hud' });
  /** The scoreboard; the game places it in the top bar. */
  readonly board = h('div', { className: 'scoreboard', hidden: true });
  private pushBtn = h(
    'button',
    { className: 'chip push cap', hidden: true, ariaPressed: 'false' },
    h('span', { className: 'call-k' }, 'Push out:'),
    ' ',
    h('span', { className: 'call-v' }, 'off'),
  );
  private callBtn = h('button', { className: 'chip call cap', hidden: true, ariaLabel: 'Called shot' });
  private picker = h('div', { className: 'pick-bar cap', hidden: true });
  private decision = h('div', { className: 'sheet decision-sheet', hidden: true });
  private result = h('div', { className: 'sheet result-sheet', hidden: true });
  private pressure = h('div', { className: 'pressure-badge cap', hidden: true, ariaLive: 'polite' });
  /** What kind of shot it is (career): the rest, the spider, off the cushion. */
  private shotTag = h('div', { className: 'shot-tag cap', hidden: true });
  /** Captions under the scoreboard, off the cloth: the pressure ball, the call, push out. */
  private captions = h(
    'div',
    { className: 'captions' },
    this.pressure,
    this.shotTag,
    this.callBtn,
    this.picker,
    this.pushBtn,
  );
  /** The scoreboard with the captions beside it, or under it when there isn't room: the top bar. */
  readonly boardRow = h('div', { className: 'board-row' }, this.board, this.captions);
  /** Career: the XP a shot just earned, popping up beside the table. */
  private xpPop = h('div', { className: 'xp-pop', ariaLive: 'polite' });
  /** A ruling, flashed big in the middle of the screen for a moment: "Foul · ball in hand". */
  private flashEl = h('div', { className: 'flash', role: 'status', hidden: true });
  private flashTimer = 0;
  /** When the message on screen fades (performance.now() time). */
  private flashEnds = 0;
  private pushOn = false;

  constructor(private cb: MatchHudCallbacks) {
    this.pushBtn.addEventListener('click', () => {
      this.pushOn = !this.pushOn;
      this.showPush();
      cb.onPushOut(this.pushOn);
    });
    window.addEventListener('resize', () => this.markWrap());
    // Shot messages sit just below the scoreboard, however tall it is.
    // The ball rail rides on the names' line when it fits; the board styles itself for either.
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--board-h', `${this.boardRow.offsetHeight}px`);
    }).observe(this.boardRow);
    this.root.append(this.xpPop, this.flashEl, this.decision, this.result);
  }

  /** Career: a badge for a hard shot (a money ball, the rest, the cushion), or null to hide it. */
  setPressure(label: string | null, level = 0): void {
    this.pressure.hidden = !label;
    if (!label) return;
    if (this.pressure.dataset.label !== label) {
      this.pressure.dataset.label = label;
      this.pressure.replaceChildren(
        h('span', { className: 'call-k', ariaHidden: 'true' }, '♥'),
        h('span', { className: 'call-v' }, label),
      );
    }
    this.pressure.style.setProperty('--beat', `${Math.max(0.45, 1.1 - level * 0.6)}s`);
  }

  /** The kind of shot, in a word: "rest", "spider", "cushion"; null hides it. */
  setShot(label: string | null): void {
    this.shotTag.hidden = !label;
    if (!label || this.shotTag.dataset.label === label) return;
    this.shotTag.dataset.label = label;
    this.shotTag.replaceChildren(
      h('span', { className: 'call-k' }, 'Shot:'),
      h('span', { className: 'call-v' }, label),
    );
  }

  /** Shows the scoreboard for the current turn, or hides it (practice). */
  showBoard(
    info: {
      game: MatchGame;
      players: [string, string];
      score: [number, number];
      raceTo: number;
      turn: Turn;
      frame?: BoardFrame | null;
      /** The TV ball rail: rotation games' balls in order, or each player's 8-ball group. */
      rail?: RailSegment[] | null;
    } | null,
  ): void {
    this.board.hidden = info === null;
    if (!info) return;
    const { game, players, score, raceTo, turn, frame, rail } = info;
    const look = GAME_LOOK[game];
    this.board.className = `scoreboard sb-${look.family}`;
    this.board.dataset.game = game;
    this.board.style.setProperty('--sb-accent', look.accent);
    this.board.style.setProperty('--sb-ink', look.ink);
    // The captions and flashes wear the same colours as the board.
    for (const el of [this.boardRow, this.root]) {
      el.dataset.look = look.family;
      el.style.setProperty('--sb-accent', look.accent);
      el.style.setProperty('--sb-ink', look.ink);
    }

    const badge = h('div', { className: 'badge', ariaHidden: 'true' });
    const bb = h(
      'span',
      { className: `bb${look.stripe ? ' stripe' : ''}${look.number ? '' : ' plain'}` },
      look.number ?? '',
    );
    bb.style.setProperty('--c', look.ball);
    badge.append(bb);

    const side = (i: number) =>
      h(
        'div',
        { className: `side p${i}${turn.player === i ? ' active' : ''}` },
        h('span', { className: 'name', title: players[i]! }, players[i]!),
        turn.player === i && (turn.visits ?? 1) > 1
          ? h('span', { className: 'tag', title: 'Visits' }, `${turn.visits} visits`)
          : '',
        turn.player === i && turn.fouls > 0
          ? h('span', { className: 'fouls', title: 'Fouls in a row' }, '●'.repeat(turn.fouls))
          : '',
        h('span', { className: 'score' }, String(frame ? frame.points[i] : score[i])),
        // Points games over several frames: frames won, in a pill beside the points.
        frame && raceTo > 1 ? h('span', { className: 'fr', title: 'Frames won' }, String(score[i])) : '',
      );

    // The middle says what wins: the race (with frames won either side, in points games), or the
    // points target in a one-game match.
    const goal = (label: string, value: number) =>
      h(
        'span',
        { className: 'goal' },
        h('span', { className: 'lbl' }, label),
        h('span', { className: 'num' }, String(value)),
      );
    const mid = h('div', { className: 'mid' });
    const snooker = !!frame && frame.remaining !== null;
    if (raceTo > 1) mid.append(snooker ? goal('best of', raceTo * 2 - 1) : goal('race to', raceTo));
    else if (frame?.target) mid.append(goal('first to', frame.target));
    // No rail: the ball on sits in the middle.
    const target = turn.targets[0];
    if (!frame && !rail?.length && target) mid.append(this.ballDot(target, 'on'));

    const strip = h('div', { className: 'strip' }, badge, side(0), mid, side(1));
    const ballOn = turn.targets.length === 1 ? target : undefined;
    const band = rail?.length
      ? this.railRow(rail, ballOn, turn.player)
      : frame
        ? this.notes(frame, turn, raceTo)
        : null;
    this.board.replaceChildren(strip, band ?? '');
    this.markWrap();
  }

  /** A small ball, as on the rail. */
  private ballDot(id: string, extra = ''): HTMLElement {
    const art = ballArt(id);
    const dot = h(
      'span',
      {
        className: `rb${art.stripe ? ' stripe' : ''}${art.number ? '' : ' plain'}${extra ? ` ${extra}` : ''}`,
      },
      art.number ?? '',
    );
    dot.style.setProperty('--c', art.stripe ?? art.base);
    return dot;
  }

  /** Points games: the break, what is on, what is left, and what is needed, as broadcast notes. */
  private notes(frame: BoardFrame, turn: Turn, raceTo: number): HTMLElement | null {
    const out: HTMLElement[] = [];
    const note = (cls: string, ...parts: (Node | string)[]) =>
      out.push(h('span', { className: `note ${cls}` }, ...parts));
    const b = (text: string | number) => h('b', {}, String(text));
    if (frame.break > 0) note('hot', 'break', b(frame.break));
    if (frame.remaining !== null) {
      // Snooker: the ball on, the points left and any snookers needed.
      const target = turn.targets[0];
      if (turn.freeBall) note('', b('free ball'));
      else if (target) {
        const label = onLabel(turn);
        note(
          '',
          'on',
          target.startsWith('red') || label === 'a colour' ? '' : this.ballDot(target),
          b(label),
        );
      }
      note('', b(frame.remaining), 'left');
      const snookers = snookersRequired(frame.points, frame.remaining, turn.targets);
      if (snookers > 0) note('warn', b(snookers), `snooker${snookers > 1 ? 's' : ''} req.`);
    } else {
      // The ball each player strikes (billiards), or any ball (Free pyramid).
      if (turn.cueBallChoices) note('', b('any ball'));
      else if (turn.cueBall && turn.cueBall !== 'cue') note('', 'playing', this.ballDot(turn.cueBall));
      if (turn.mustCall) note('', b('call your shots'));
      if (raceTo > 1 && frame.target) note('', 'game to', b(frame.target));
    }
    if (!out.length) return null;
    return h('div', { className: 'band notes' }, ...out);
  }

  /**
   * Puts the band (rail or notes) on the names' line when the top bar has room for both, else
   * under them (`wrapped`). Measured from the natural widths, so the board is only as wide as it
   * needs to be either way. Phones in portrait always stack.
   */
  private markWrap(): void {
    const board = this.board;
    const strip = board.querySelector<HTMLElement>('.strip');
    const band = board.querySelector<HTMLElement>('.band');
    const bar = board.parentElement;
    if (!strip || !band || !bar || board.hidden) {
      board.classList.remove('wrapped', 'tight');
      return;
    }
    if (window.matchMedia('(max-width: 560px)').matches) {
      board.classList.remove('tight');
      board.classList.add('wrapped');
      return;
    }
    const css = getComputedStyle(bar);
    const gap = parseFloat(css.columnGap) || 0;
    let room = bar.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    for (const el of bar.children)
      if (el !== board && (el as HTMLElement).offsetWidth) room -= (el as HTMLElement).offsetWidth + gap;
    // Try the band at its own size, then a tighter rail, before giving it a second line (which
    // would reach down over the pockets).
    const fits = () => {
      board.classList.add('measure');
      const need = strip.offsetWidth + band.offsetWidth + 2;
      board.classList.remove('measure');
      return need <= room;
    };
    board.classList.remove('wrapped', 'tight');
    if (fits()) return;
    board.classList.add('tight');
    if (fits()) return;
    board.classList.remove('tight');
    board.classList.add('wrapped');
  }

  /** The balls in order, potted ones greyed out; the ball on is ringed. */
  private railRow(rail: RailSegment[], on: string | undefined, player: number): HTMLElement {
    const all = rail.flatMap((s) => s.balls);
    const left = all.filter((b) => !b.down).length;
    const ballDot = (b: { id: string; down: boolean }) => {
      const art = ballArt(b.id);
      const dot = h(
        'span',
        {
          className: `rb${art.stripe ? ' stripe' : ''}${art.number ? '' : ' plain'}${b.down ? ' down' : ''}${b.id === on && !b.down ? ' on' : ''}`,
          title: `${art.number ? `${b.id} ball` : 'Ball'}${b.down ? ': potted' : ''}`,
        },
        art.number ?? '',
      );
      dot.dataset.ball = b.id;
      dot.style.setProperty('--c', art.stripe ?? art.base);
      return dot;
    };
    return h(
      'div',
      { className: 'band rail', ariaLabel: `${left} of ${all.length} balls left` },
      ...rail.map((seg) =>
        h(
          'span',
          {
            className: `rail-seg${seg.seat === undefined ? '' : ` seat${seg.seat === player ? ' mine' : ''}`}`,
          },
          seg.label ? h('span', { className: 'rail-label' }, seg.label) : '',
          ...seg.balls.map(ballDot),
        ),
      ),
    );
  }

  /** Greys out a ball on the rail as it drops, mid-shot (the board catches up after the shot). */
  railPotted(id: string): void {
    for (const el of this.board.querySelectorAll<HTMLElement>('.rail .rb'))
      if (el.dataset.ball === id) el.classList.add('down');
  }

  setPushAvailable(can: boolean): void {
    this.pushBtn.hidden = !can;
    if (!can && this.pushOn) {
      this.pushOn = false;
      this.showPush();
    }
  }

  private showPush(): void {
    this.pushBtn.classList.toggle('on', this.pushOn);
    this.pushBtn.ariaPressed = String(this.pushOn);
    this.pushBtn.lastElementChild!.textContent = this.pushOn ? 'on' : 'off';
  }

  /** Shows the current call (or hides the chip when the shot needs no call). */
  showCall(call: CallChoice, manual: boolean, visible: boolean): void {
    if (!this.tag(visible)) return;
    if (call === 'safety') this.fillTag('Call', manual, null, 'safety');
    // The pocket glows on the table: the tag names only the ball.
    else if (call) this.fillTag('Call', manual, call.ball, '', false, call.ball);
    else this.fillTag('Call', manual, null, 'a shot', true);
  }

  /** Shows the nominated ball (snooker) on the call chip. */
  showNomination(ball: string | null, manual: boolean, visible: boolean): void {
    if (!this.tag(visible)) return;
    if (ball) this.fillTag('Nom', manual, ball, ballWord(ball));
    else this.fillTag('Nom', manual, null, 'a ball', true);
  }

  /** Shows the ball the player will strike (Free pyramid: any ball may be chosen). */
  showCueBall(label: string, visible: boolean): void {
    if (!this.tag(visible)) return;
    this.fillTag('Cue ball', true, null, label);
    this.callBtn.classList.remove('on');
  }

  /** Shows or hides the call tag; true when it shows. */
  private tag(visible: boolean): boolean {
    this.callBtn.hidden = !visible;
    return visible;
  }

  /**
   * The call tag, styled like a caption under the scoreboard: what kind of call, the ball, and where.
   * Its text reads as one line ("Call: 10 (auto)") for screen readers and tests,
   * though the ball itself is only drawn.
   */
  private fillTag(
    kind: string,
    manual: boolean,
    ball: string | null,
    value: string,
    ask = false,
    /** Words for the drawn ball, for screen readers (and tests): the number on a pool ball. */
    said = '',
  ): void {
    const dot = ball ? this.ballDot(ball, 'call-ball') : null;
    if (dot) {
      dot.dataset.n = dot.textContent ?? '';
      dot.textContent = '';
      dot.ariaHidden = 'true';
    }
    this.callBtn.replaceChildren(
      h('span', { className: 'call-k' }, `${kind}:`),
      ' ',
      ...(dot ? [dot] : []),
      ...(said ? [h('span', { className: 'sr-only' }, said)] : []),
      ...(value ? [h('span', { className: `call-v${ask ? ' ask' : ''}` }, value)] : []),
    );
    this.callBtn.classList.toggle('on', manual);
  }

  /**
   * Shows the slim bar used while picking a ball/pocket on the table (top-down view), or hides it
   * when `text` is null. The table itself stays visible and clickable.
   */
  showPickBar(text: string | null, actions: { label: string; run: () => void }[] = []): void {
    this.picker.hidden = text === null;
    if (text === null) return;
    // A caption like the call's: what to tap, then the way out.
    this.picker.replaceChildren(
      h('span', { className: 'call-k' }, 'Pick:'),
      h('span', { className: 'call-v ask' }, text),
      ...actions.map((a) => h('button', { className: 'pick-act', onclick: a.run }, a.label)),
    );
  }

  onCallClick(handler: () => void): void {
    this.callBtn.addEventListener('click', handler);
  }

  get pushOut(): boolean {
    return this.pushOn && !this.pushBtn.hidden;
  }

  /**
   * Flashes a message up in the middle of the screen for a moment: a heading (a ruling, say "Foul ·
   * ball in hand") over a line of detail. It lets taps through and fades on its own.
   */
  flash(title: string, detail = '', kind: 'foul' | 'info' = 'info', ms?: number): void {
    const el = this.flashEl;
    el.className = `flash ${kind}`;
    el.replaceChildren(
      ...(title ? [h('strong', {}, title)] : []),
      ...(detail ? [h('span', {}, detail)] : []),
    );
    el.hidden = false;
    // Restart the animation each time.
    void el.offsetWidth;
    const time = ms ?? (detail.length > 60 ? 3600 : 2600);
    el.style.setProperty('--flash-ms', `${time}ms`);
    el.classList.add('show');
    window.clearTimeout(this.flashTimer);
    this.flashEnds = performance.now() + time;
    this.flashTimer = window.setTimeout(() => (el.hidden = true), time);
  }

  /** How much longer the message on screen needs to be read, in milliseconds (0 when there is none). */
  get reading(): number {
    return this.flashEl.hidden ? 0 : Math.max(0, this.flashEnds - performance.now());
  }

  /** A message without a ruling: flashed like one, under a short heading if there is one. Empty clears it. */
  say(text: string, ms = 3500, title = ''): void {
    if (!text) {
      window.clearTimeout(this.flashTimer);
      this.flashEl.hidden = true;
      return;
    }
    this.flash(title, text, 'info', ms);
  }

  showDecision(prompt: string | null, choices: { id: string; label: string }[] = []): void {
    this.decision.hidden = prompt === null;
    if (prompt === null) return;
    this.decision.replaceChildren(
      h('p', {}, prompt),
      h(
        'div',
        { className: 'row' },
        ...choices.map((c) =>
          h('button', { className: 'chip', onclick: () => this.cb.onDecision(c.id) }, c.label),
        ),
      ),
    );
  }

  /** Career: shows the XP one shot earned (and any skill it took up), then fades it out. */
  showXp(items: GainItem[]): void {
    if (!items.length) return;
    // Single file down the side, rises first; past six a second column.
    const card = h('div', { className: `xp-card${items.some((i) => i.kind === 'up') ? ' up' : ''}` });
    card.style.setProperty('--rows', String(Math.min(6, items.length)));
    card.append(
      ...items.map((g, i) => {
        const chip = gainChip(g);
        chip.style.setProperty('--i', String(i));
        return chip;
      }),
    );
    // One shot at a time: the last shot's card makes way.
    for (const old of this.xpPop.children) old.classList.add('out');
    this.xpPop.append(card);
    while (this.xpPop.childElementCount > 2) this.xpPop.firstElementChild!.remove();
    window.setTimeout(
      () => card.classList.add('out'),
      items.some((i) => i.kind === 'up' || i.kind === 'feat') ? 3600 : 2400,
    );
    card.addEventListener('animationend', (e) => {
      if (e.animationName === 'xp-out') card.remove();
    });
  }

  /** `again` labels the main button once the match is over (a drill says "Go again"). */
  showResult(
    title: string | null,
    detail: string | ResultDetail = '',
    matchOver = false,
    again = 'New match',
    alt: string | null = null,
  ): void {
    this.result.hidden = title === null;
    // With a result up, the shot controls step aside for it.
    document.body.classList.toggle('result-open', title !== null);
    this.result.classList.toggle('full', title !== null && typeof detail !== 'string');
    if (title === null) return;
    // The sheet says it all: no need for the same line flashed over it.
    this.say('');
    const d = typeof detail === 'string' ? null : detail;
    const body = d ? this.resultBody(d) : [h('p', {}, detail as string)];
    if (d?.celebrate) this.confetti();
    this.result.replaceChildren(
      d?.badge ? h('div', { className: 'result-badge' }, d.badge) : '',
      h('h2', {}, title),
      ...body,
      h(
        'div',
        { className: 'row wrap result-actions' },
        matchOver
          ? h('button', { className: 'chip on', onclick: () => this.cb.onNewMatch() }, again)
          : h('button', { className: 'chip on', onclick: () => this.cb.onNextRack() }, 'Next rack'),
        alt ? h('button', { className: 'chip', onclick: () => this.cb.onAlt() }, alt) : '',
        h('button', { className: 'chip watch', onclick: () => this.cb.onWatch() }, 'Watch again'),
        h('button', { className: 'chip', onclick: () => this.cb.onHome() }, 'Home'),
      ),
    );
  }

  /** Confetti in ball colours, bursting up from behind the sheet and falling away. */
  private confetti(): void {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const burst = h('div', { className: 'confetti', ariaHidden: 'true' });
    for (let i = 0; i < 28; i++) {
      const bit = h('span', {});
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const dist = 140 + Math.random() * 200;
      bit.style.setProperty('--x', `${Math.cos(angle) * dist}px`);
      bit.style.setProperty('--y', `${Math.sin(angle) * dist}px`);
      bit.style.setProperty('--r', `${(Math.random() - 0.5) * 1080}deg`);
      bit.style.setProperty('--c', CONFETTI[i % CONFETTI.length]!);
      bit.style.setProperty('--d', `${Math.random() * 0.15}s`);
      if (i % 3 === 0) bit.classList.add('round');
      burst.append(bit);
    }
    this.root.append(burst);
    window.setTimeout(() => burst.remove(), 2200);
  }

  private resultBody(d: ResultDetail): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (d.score) out.push(h('div', { className: 'result-score' }, d.score));
    if (d.race) out.push(raceBoard(d.race));
    if (d.situation) out.push(h('p', { className: 'result-situation' }, d.situation));
    for (const n of d.notes ?? []) out.push(h('p', { className: 'result-note' }, n));
    if (d.quote)
      out.push(
        h('blockquote', { className: 'result-quote' }, `“${d.quote.text}”`, h('cite', {}, d.quote.who)),
      );
    const panels: HTMLElement[] = [];
    if (d.stats && d.stats.rows.length) {
      const { columns, rows } = d.stats;
      panels.push(
        h(
          'section',
          { className: 'result-panel' },
          h('h3', {}, d.stats.title ?? 'Performance'),
          h(
            'table',
            { className: 'result-stats' },
            h('thead', {}, h('tr', {}, h('th', {}, ''), ...columns.map((c) => h('th', {}, c)))),
            h(
              'tbody',
              {},
              ...rows.map((r) => h('tr', {}, h('th', {}, r.name), ...r.values.map((v) => h('td', {}, v)))),
            ),
          ),
        ),
      );
    }
    if (d.gains && d.gains.length)
      panels.push(
        h(
          'section',
          { className: 'result-panel' },
          h('h3', {}, d.gainsTitle ?? 'Progress'),
          h('div', { className: 'gains' }, ...d.gains.map(gainChip)),
        ),
      );
    if (panels.length) out.push(h('div', { className: 'result-panels' }, ...panels));
    return out;
  }
}
