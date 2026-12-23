import type { ShotDeclaration } from '@cuesports/rules';
import { MATCH_GAME_IDS, type MatchSnapshot } from './match';
import type { BallAt, Highlight, MatchRecord, ShotRecord } from './record';

/**
 * Links that carry what they show: a shot to watch, or a match being played by link. Shots replay
 * exactly from the balls and the stroke, so nothing has to be kept on a server. The part after the
 * "#" is compressed JSON and never leaves the two devices.
 *
 * A link can come from anyone, so everything read from one is checked before it is used.
 */

const MAX_LINK = 60_000;
const MAX_JSON = 600_000;

const toBase64Url = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Reads a stream to the end, giving up once it is longer than any link of ours could be. */
async function drain(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) {
      void reader.cancel();
      throw new Error('link too long');
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const through = (bytes: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream) =>
  new Blob([bytes]).stream().pipeThrough(t);

/** Packs a value for a link: "z" and compressed, or "j" and plain where the browser can't. */
export async function pack(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  if (typeof CompressionStream === 'undefined') return `j${toBase64Url(bytes)}`;
  return `z${toBase64Url(await drain(through(bytes, new CompressionStream('deflate-raw')), MAX_JSON))}`;
}

export async function unpack(s: string): Promise<unknown> {
  if (s.length > MAX_LINK) throw new Error('link too long');
  const bytes = fromBase64Url(s.slice(1));
  const plain =
    s[0] === 'z' ? await drain(through(bytes, new DecompressionStream('deflate-raw')), MAX_JSON) : bytes;
  return JSON.parse(new TextDecoder().decode(plain)) as unknown;
}

// ---------------------------------------------------------------------------------------------
// Checking what came in

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, max = 100): x is number =>
  typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= max;
const text = (x: unknown, max: number): string => (typeof x === 'string' ? x.slice(0, max) : '');
const id = (x: unknown): x is string => typeof x === 'string' && /^[\w-]{1,24}$/.test(x);
const seat = (x: unknown): x is 0 | 1 => x === 0 || x === 1;
const list = (x: unknown, max: number): unknown[] => {
  if (!Array.isArray(x) || x.length > max) throw new Error('bad list');
  return x;
};
const need = (ok: boolean): void => {
  if (!ok) throw new Error('bad link');
};
const names = (x: unknown): [string, string] => {
  const [a, b] = list(x, 2);
  return [text(a, 24) || 'Player 1', text(b, 24) || 'Player 2'];
};

function readShot(x: unknown): ShotRecord {
  if (!isObj(x) || !isObj(x.shot) || !isObj(x.shot.tip)) throw new Error('bad shot');
  const { shot: s } = x;
  const tip = s.tip as Obj;
  need(seat(x.player) && id(s.ball) && num(s.aim) && num(s.elevation, 2) && num(s.speed, 20));
  need(num(tip.a, 1) && num(tip.b, 1));
  const before = list(x.before, 40).map((b): BallAt => {
    const at = list(b, 3);
    need(id(at[0]) && (at.length === 1 || (at.length === 3 && num(at[1], 5) && num(at[2], 5))));
    return at as unknown as BallAt;
  });
  need(before.some((b) => b[0] === s.ball && b.length === 3));
  return {
    player: x.player as number,
    before,
    shot: {
      ball: s.ball as string,
      aim: s.aim as number,
      elevation: s.elevation as number,
      tip: { a: tip.a as number, b: tip.b as number },
      speed: s.speed as number,
    },
    decl: (isObj(x.decl) ? x.decl : {}) as ShotDeclaration,
    firstHit: id(x.firstHit) ? x.firstHit : null,
    potted: list(x.potted, 40).filter(id),
    fouls: list(x.fouls, 20).filter(id),
    scored: num(x.scored, 1000) ? x.scored : 0,
    isBreak: x.isBreak === true,
  };
}

function readSpecs(x: unknown): MatchRecord['specs'] {
  need(isObj(x));
  const out: MatchRecord['specs'] = {};
  for (const [k, v] of Object.entries(x as Obj).slice(0, 40)) {
    const [r, m] = list(v, 2);
    need(id(k) && num(r, 0.1) && r > 0.01 && num(m, 1) && m > 0.01);
    out[k] = [r as number, m as number];
  }
  return out;
}

const cloth = (x: unknown): MatchRecord['cloth'] => (x === 'fast' || x === 'slow' ? x : 'medium');

/** A shared shot, as a highlight ready to watch. */
export function readHighlight(x: unknown): Highlight {
  if (!isObj(x) || x.v !== 1 || !isObj(x.h)) throw new Error('bad link');
  const { h } = x;
  return {
    id: 'shared',
    date: Date.now(),
    title: text(h.title, 80) || 'A shared shot',
    game: MATCH_GAME_IDS.find((g) => g === h.game) ?? null,
    ...(id(h.table) ? { table: h.table } : {}),
    cloth: cloth(h.cloth),
    ...(h.cushions === 'lively' || h.cushions === 'dead' ? { cushions: h.cushions } : {}),
    players: names(h.players),
    specs: readSpecs(h.specs),
    shot: readShot(h.shot),
  };
}

export const shotLink = async (h: Highlight, base: string): Promise<string> =>
  `${base}#shot=${await pack({ v: 1, h })}`;

// ---------------------------------------------------------------------------------------------
// A match by link: each visit goes to the other player as a link with the match as it stands

export const shotCount = (r: MatchRecord): number => r.racks.reduce((n, k) => n + k.shots.length, 0);

/** A record with only the shots from number `from` on (counting through the racks). */
export function shotsFrom(r: MatchRecord, from: number): MatchRecord {
  let n = 0;
  return {
    ...r,
    racks: r.racks.map((k) => {
      const shots = k.shots.filter(() => n++ >= from);
      return { ...k, shots };
    }),
  };
}

export interface LinkTurn {
  /** The match, its record holding only the shots new to the other player. */
  snap: MatchSnapshot;
  /** Shots played in the match so far. */
  shots: number;
}

export const matchLink = async (s: MatchSnapshot, base: string): Promise<string> => {
  const link = s.config.link!;
  const turn: LinkTurn = {
    snap: { ...s, record: shotsFrom(s.record, link.from) },
    shots: shotCount(s.record),
  };
  return `${base}#match=${await pack({ v: 1, ...turn })}`;
};

/** A turn from a link, seen from the other player's seat. */
export function readTurn(x: unknown): LinkTurn {
  if (!isObj(x) || x.v !== 1 || !isObj(x.snap) || !num(x.shots, 5000)) throw new Error('bad link');
  const s = structuredClone(x.snap) as unknown as MatchSnapshot;
  need(isObj(s.config) && isObj(s.config.link) && isObj(s.state) && isObj(s.turn) && isObj(s.record));
  const c = s.config;
  const link = c.link!;
  need(MATCH_GAME_IDS.includes(c.game) && id(link.id) && seat(link.seat));
  need(Number.isInteger(c.raceTo) && c.raceTo >= 1 && c.raceTo <= 50);
  need(seat(s.turn.player) && seat(s.breaker) && Number.isInteger(s.rack) && num(s.rack, 200));
  need(list(s.score, 2).length === 2 && s.score.every((n) => num(n, 100)));
  need(list(s.rng, 4).length === 4 && s.rng.every((n) => Number.isInteger(n)));
  for (const b of list(s.balls, 40) as typeof s.balls)
    need(isObj(b) && id(b.id) && isObj(b.pos) && num(b.pos.x, 5) && num(b.pos.y, 5) && num(b.radius, 0.1));
  s.balls = s.balls.map((b) => {
    const q = b.orient as unknown;
    const turned = isObj(q) && num(q.x, 2) && num(q.y, 2) && num(q.z, 2) && num(q.w, 2);
    return {
      ...b,
      vel: { x: 0, y: 0 },
      spin: { x: 0, y: 0, z: 0 },
      orient: turned ? b.orient : { x: 0, y: 0, z: 0, w: 1 },
      state: b.state === 'pocketed' ? 'pocketed' : 'stationary',
    };
  });
  c.players = names(c.players);
  // Nothing of the sender's own set-up: no computer, career, drill or room.
  c.ai = null;
  for (const k of ['career', 'drill', 'room', 'aiLook', 'aiTraits', 'aiAttack'] as const) delete c[k];
  c.link = { id: link.id, seat: link.seat === 0 ? 1 : 0, from: x.shots };
  s.cloth = cloth(s.cloth);
  s.message = text(s.message, 300);
  s.record = {
    id: link.id,
    date: num(s.record.date, 1e14) ? s.record.date : Date.now(),
    config: structuredClone(c),
    cloth: s.cloth,
    specs: readSpecs(s.record.specs),
    racks: (list(s.record.racks, 200) as unknown[]).map((r) => {
      if (!isObj(r)) throw new Error('bad rack');
      return {
        breaker: seat(r.breaker) ? r.breaker : 0,
        shots: list(r.shots, 1000).map(readShot),
        winner: seat(r.winner) ? r.winner : null,
        reason: text(r.reason, 60),
      };
    }),
    score: [s.score[0], s.score[1]],
    winner: seat(s.record.winner) ? s.record.winner : null,
  };
  return { snap: s, shots: x.shots };
}

/** The whole record: what this device already has, then the shots that came in. */
export function mergeRecord(mine: MatchRecord, theirs: MatchRecord): MatchRecord {
  return {
    ...theirs,
    racks: theirs.racks.map((r, i) => ({ ...r, shots: [...(mine.racks[i]?.shots ?? []), ...r.shots] })),
  };
}

export type SharedLink = { kind: 'shot'; highlight: Highlight } | { kind: 'match'; turn: LinkTurn };

/** What the page's address carries, if anything. Throws if it is one of ours but can't be read. */
export async function readLink(hash: string): Promise<SharedLink | null> {
  const m = /^#(shot|match)=([\w-]+)$/.exec(hash);
  if (!m) return null;
  const data = await unpack(m[2]!);
  return m[1] === 'shot'
    ? { kind: 'shot', highlight: readHighlight(data) }
    : { kind: 'match', turn: readTurn(data) };
}

/** Hands a link over: the phone's share sheet, or the clipboard. */
export async function sendLink(
  title: string,
  body: string,
  url: string,
): Promise<'shared' | 'copied' | 'cancelled'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: body, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}
