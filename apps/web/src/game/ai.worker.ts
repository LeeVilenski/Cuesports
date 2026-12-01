/// <reference lib="webworker" />
import { chooseShot, type AiShot, type Traits } from '@cuesports/ai';
import type { BallState, ShotInput } from '@cuesports/physics';
import {
  BALKLINE_47_2,
  BALKLINE_71_2,
  ENGLISH_BILLIARDS,
  ENGLISH_POOL,
  NINE_BALL,
  SNOOKER,
  TEN_BALL,
  THREE_CUSHION,
  RUSSIAN_PYRAMID,
  CHINESE_8BALL,
  STRAIGHT_POOL,
  ONE_POCKET,
  COWBOY_POOL,
  SLOSH,
  type Ruleset,
  type Turn,
} from '@cuesports/rules';
import type { TableSpec } from '@cuesports/shared';

export interface AiRequest {
  id: number;
  game: string;
  options: unknown;
  state: unknown;
  turn: Turn;
  balls: BallState[];
  me: number;
  level: number;
  seed: number;
  simTable: TableSpec;
  budgetMs: number;
  /** Personality: −1 cautious to 1 attacking. */
  attack?: number;
  /** What sets the player apart at their level. */
  traits?: Partial<Traits>;
  /** How big the shot is, 0 to 1. */
  pressure?: number;
  /** Shots already tried from this position that failed to hit a ball on. */
  failed?: ShotInput[];
}

export interface AiResponse {
  id: number;
  ai: AiShot;
  ms: number;
}

const RULESETS: Record<string, Ruleset<unknown, unknown>> = {
  'nine-ball': NINE_BALL as Ruleset<unknown, unknown>,
  'ten-ball': TEN_BALL as Ruleset<unknown, unknown>,
  snooker: SNOOKER as Ruleset<unknown, unknown>,
  english: ENGLISH_POOL as Ruleset<unknown, unknown>,
  billiards: ENGLISH_BILLIARDS as Ruleset<unknown, unknown>,
  'three-cushion': THREE_CUSHION as Ruleset<unknown, unknown>,
  'balkline-47-2': BALKLINE_47_2 as Ruleset<unknown, unknown>,
  'balkline-71-2': BALKLINE_71_2 as Ruleset<unknown, unknown>,
  pyramid: RUSSIAN_PYRAMID as Ruleset<unknown, unknown>,
  'chinese-8ball': CHINESE_8BALL as Ruleset<unknown, unknown>,
  'straight-pool': STRAIGHT_POOL as Ruleset<unknown, unknown>,
  'one-pocket': ONE_POCKET as Ruleset<unknown, unknown>,
  cowboy: COWBOY_POOL as Ruleset<unknown, unknown>,
  slosh: SLOSH as Ruleset<unknown, unknown>,
};

self.onmessage = (e: MessageEvent<AiRequest>) => {
  const r = e.data;
  const t0 = performance.now();
  const ai = chooseShot({
    ruleset: RULESETS[r.game]!,
    options: r.options,
    state: r.state,
    turn: r.turn,
    balls: r.balls,
    me: r.me,
    level: r.level,
    seed: r.seed,
    simTable: r.simTable,
    budgetMs: r.budgetMs,
    attack: r.attack ?? 0,
    ...(r.traits ? { traits: r.traits } : {}),
    pressure: r.pressure ?? 0,
    failed: r.failed ?? [],
    now: () => performance.now(),
  });
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({
    id: r.id,
    ai,
    ms: performance.now() - t0,
  } satisfies AiResponse);
};
