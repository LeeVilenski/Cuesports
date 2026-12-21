import type { Call } from './referee';
import type { Sound } from './sound';

/**
 * Plays the referee's calls. Each token is a recorded clip where one exists
 * (public/voice/referee, listed in clips.json) and text-to-speech where it doesn't, so the
 * referee works with no recordings at all and gets better as clips are added.
 */

/** clips.json: each clip id and its takes (files), e.g. { "foul": ["foul.mp3", "foul_2.mp3"] }. */
export type ClipManifest = Record<string, string[]>;

/** A run of a call: one clip, or words for text-to-speech (missing clips side by side are spoken as one). */
export type Segment = { clip: string } | { speak: string };

/** Splits a call into clips and spoken runs. */
export function segments(call: Call, has: (id: string) => boolean): Segment[] {
  const out: Segment[] = [];
  for (const t of call) {
    const prev = out.at(-1);
    if (has(t.id)) out.push({ clip: t.id });
    else if (prev && 'speak' in prev) prev.speak += ` ${t.text}`;
    else out.push({ speak: t.text });
  }
  return out;
}

/** Silence between the clips of one call, and between calls (s). */
const WORD_GAP = 0.05;
const CALL_GAP = 0.4;

const DIR = 'voice/referee/';
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const wait = (s: number) => new Promise<void>((ok) => window.setTimeout(ok, s * 1000));

export class RefereeVoice {
  private buffers = new Map<string, AudioBuffer[]>();
  private lastTake = new Map<string, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private queue: Call[] = [];
  private running = false;
  /** Bumped to cancel whatever is playing. */
  private generation = 0;
  private current: AudioBufferSourceNode | null = null;
  private voice: SpeechSynthesisVoice | null = null;

  constructor(private readonly sound: Sound) {
    const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    if (synth) {
      const pick = () => (this.voice = pickVoice(synth.getVoices()));
      pick();
      synth.addEventListener?.('voiceschanged', pick);
    }
  }

  /** Fetches the list of recordings and decodes them. Call once audio is unlocked. */
  load(): Promise<void> {
    const ctx = this.sound.context;
    if (!ctx) return Promise.resolve();
    this.loading ??= fetch(asset(`${DIR}clips.json`))
      .then((r) => (r.ok ? (r.json() as Promise<ClipManifest>) : {}))
      .catch((): ClipManifest => ({}))
      .then(async (manifest: ClipManifest) => {
        await Promise.all(
          Object.entries(manifest).map(async ([id, files]) => {
            const takes = await Promise.all(files.map((f) => decode(ctx, asset(DIR + f))));
            const got = takes.filter((b): b is AudioBuffer => b !== null);
            if (got.length) this.buffers.set(id, got);
          }),
        );
      });
    return this.loading;
  }

  /**
   * Says the calls after whatever is being said now. Calls still waiting from before are dropped:
   * the referee doesn't fall behind the game.
   */
  say(calls: Call[]): void {
    if (!calls.length || this.sound.voiceLevel <= 0) return;
    this.queue = [...calls];
    if (!this.running) void this.run();
  }

  /** Stops at once (a new match, the app in the background). */
  stop(): void {
    this.generation++;
    this.queue = [];
    this.current?.stop();
    this.current = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.sound.duck(false);
  }

  private async run(): Promise<void> {
    this.running = true;
    const gen = this.generation;
    if (this.loading) await this.loading;
    this.sound.duck(true);
    while (this.queue.length && gen === this.generation) {
      const call = this.queue.shift()!;
      for (const seg of segments(call, (id) => this.buffers.has(id))) {
        if (gen !== this.generation) break;
        if ('clip' in seg) await this.playClip(seg.clip);
        else await this.speak(seg.speak);
        await wait(WORD_GAP);
      }
      if (this.queue.length) await wait(CALL_GAP);
    }
    if (gen === this.generation) this.sound.duck(false);
    this.running = false;
    // A stop() during the last call may have left new calls behind it.
    if (this.queue.length) void this.run();
  }

  private playClip(id: string): Promise<void> {
    const out = this.sound.voiceOut();
    const takes = this.buffers.get(id);
    if (!out || !takes?.length) return Promise.resolve();
    // A different take from last time, where there is one.
    const last = this.lastTake.get(id);
    const pool = takes.length > 1 ? takes.filter((b) => b !== last) : takes;
    const buffer = pool[Math.floor(Math.random() * pool.length)]!;
    this.lastTake.set(id, buffer);
    return new Promise((done) => {
      const src = out.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(out.node);
      src.onended = () => {
        if (this.current === src) this.current = null;
        done();
      };
      this.current = src;
      src.start();
    });
  }

  private speak(text: string): Promise<void> {
    if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined')
      return Promise.resolve();
    const level = this.sound.voiceLevel;
    if (level <= 0) return Promise.resolve();
    return new Promise((done) => {
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.lang = this.voice?.lang ?? 'en-GB';
      u.rate = 0.95;
      u.volume = level;
      // Some browsers never fire end: give up waiting after a generous time.
      const timer = window.setTimeout(done, 1500 + text.length * 120);
      u.onend = u.onerror = () => {
        window.clearTimeout(timer);
        done();
      };
      speechSynthesis.speak(u);
    });
  }
}

/** A British English voice if there is one, then any English one; the device's own over network ones. */
export function pickVoice(voices: readonly Pick<SpeechSynthesisVoice, 'lang' | 'localService'>[]) {
  const score = (v: Pick<SpeechSynthesisVoice, 'lang' | 'localService'>) => {
    const lang = v.lang.replace('_', '-').toLowerCase();
    return (lang === 'en-gb' ? 4 : lang.startsWith('en') ? 2 : 0) + (v.localService ? 1 : 0);
  };
  let best: (typeof voices)[number] | null = null;
  for (const v of voices) if (score(v) >= 2 && (!best || score(v) > score(best))) best = v;
  return best as SpeechSynthesisVoice | null;
}

function decode(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  return fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
    .then((data) => new Promise<AudioBuffer>((ok, fail) => void ctx.decodeAudioData(data, ok, fail)))
    .catch(() => null);
}
