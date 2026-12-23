import type { SoundCue, SoundKind, SoundSet } from './cues';
import { crowdLevel, crowdSize, type CrowdSounds, type Stereo } from './crowd';
import type { CrowdJob } from './crowd.worker';
import { synth } from './synth';

/** At most this many sounds at once; the quietest go first (a break has dozens of clicks). */
const VOICES = 24;

/** How many takes of a kind: untagged, or split into soft and hard hits. */
type TakeCounts = number | { soft: number; hard: number };

/**
 * Recorded sounds (public/sounds; see CREDITS.md there), several takes of each so a run of
 * clicks doesn't repeat itself. The pool set is CC0 recordings of pool tables; the snooker set
 * was recorded at a snooker club, with soft and hard takes. A kind the table's set lacks, or
 * that hasn't loaded yet, falls back to the pool set and then to the synthesised sound.
 */
export const SAMPLES: Record<SoundSet, Partial<Record<SoundKind, TakeCounts>>> = {
  pool: { click: 5, strike: 3, drop: 3 },
  snooker: {
    strike: { soft: 7, hard: 6 },
    click: { soft: 7, hard: 7 },
    miscue: 6,
    cushion: { soft: 6, hard: 9 },
    net: { soft: 12, hard: 12 },
  },
};

/**
 * Kinds a set plays with another kind's recordings. The snooker set has nothing else: a jaw is
 * cushion rubber, and a ball hitting the leather at the back of a pocket is a dull cushion-like
 * knock, so neither falls back to the older pool or synthesised sounds.
 */
const SAME_AS: Record<SoundSet, Partial<Record<SoundKind, SoundKind>>> = {
  pool: {},
  snooker: { jaw: 'cushion', knock: 'cushion' },
};

/**
 * Each set's level for a kind, on top of the cue's own gain. The snooker cushion recordings
 * are big next to the rest, so cushions and jaws play at 60%. A knock against the pocket's
 * leather uses the same recordings but is the slam of a hard pot, so it plays louder.
 */
export const SET_LEVEL: Record<SoundSet, Partial<Record<SoundKind, number>>> = {
  pool: {},
  snooker: { cushion: 0.6, jaw: 0.6, knock: 1.25 },
};

/**
 * Where a set's kind looks for takes, in order. The pool set falls back to the synthesised
 * sounds; the snooker set only ever plays its own recordings (silent until they load).
 */
export function takeKeys(set: SoundSet, kind: SoundKind): string[] {
  if (set === 'snooker') return [`snooker/${SAME_AS.snooker[kind] ?? kind}`];
  return [`pool/${kind}`, `synth/${kind}`];
}

/** The files of a set's kind, each marked soft, hard or neither. */
export function sampleFiles(set: SoundSet, kind: SoundKind): { path: string; hard?: boolean }[] {
  const n = SAMPLES[set][kind];
  if (n === undefined) return [];
  const dir = set === 'pool' ? 'sounds/' : `sounds/${set}/`;
  const files = (count: number, tag?: 'soft' | 'hard') =>
    Array.from({ length: count }, (_, i) => ({
      path: `${dir}${kind}-${tag ? `${tag}-` : ''}${i + 1}.wav`,
      ...(tag ? { hard: tag === 'hard' } : {}),
    }));
  return typeof n === 'number' ? files(n) : [...files(n.soft, 'soft'), ...files(n.hard, 'hard')];
}

/**
 * Whether to play a hard take for a hit of this force (0–1). In between the two it's a matter
 * of chance, so mid-strength hits mix both rather than flip at one speed.
 */
export function wantHard(force: number, random = Math.random): boolean {
  const p = Math.min(1, Math.max(0, (force - 0.35) / 0.4));
  return random() < p;
}

interface Take {
  buffer: AudioBuffer;
  hard?: boolean;
}

/** The music (public/music, CC0 tracks; see CREDITS.md there), played in a shuffled loop. */
export const TRACKS = [
  'taken-lightly',
  'giant-steps',
  'mocha-frapp',
  'jazz-slower',
  'chill-lofi',
  'lofi-hip-hop',
] as const;

/** Music sits under the table sounds: this is its gain at the top setting. */
const MUSIC_LEVEL = 0.5;

/** The crowd at its loudest, at the top setting: under the balls, which it must never drown. */
const CROWD_LEVEL = 0.55;
/** Samples a second in the crowd's sounds: nothing in them is above 16 kHz. */
const CROWD_RATE = 32000;

export interface SoundSettings {
  /** 0–1. */
  effects: number;
  music: number;
  /** The spectators. */
  crowd: number;
  muted: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { effects: 0.8, music: 0.35, crowd: 0.65, muted: false };

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/** A shuffled copy, never starting with `avoidFirst` (so a new lap doesn't repeat the last track). */
export function shuffled<T>(items: readonly T[], avoidFirst?: T, random = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  if (a.length > 1 && a[0] === avoidFirst) a.push(a.shift()!);
  return a;
}

/**
 * Web Audio playback. The context starts on the first touch (browsers won't play sound before
 * one); until then, and where Web Audio is missing, everything is silently a no-op.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private fx: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  /** The crowd in the room: its size, its sounds, and the loops going now. */
  private crowdOf = 0;
  private crowdWorker: Worker | null = null;
  private crowdMade: CrowdSounds | null = null;
  private loops = new Map<'applause' | 'cheer', { src: AudioBufferSourceNode; gain: GainNode }>();
  private gasping = false;
  /** Takes by `set/kind`, with the synthesised ones under `synth/kind`. */
  private buffers = new Map<string, Take[]>();
  private lastTake = new Map<string, Take>();
  /** The current table's recordings, and the sets loading or loaded. */
  private soundSet: SoundSet = 'pool';
  private loaded = new Set<SoundSet>();
  private voices: { src: AudioBufferSourceNode; gain: number; end: number }[] = [];
  /** The app is in the background: everything stays silent until it comes back. */
  private hidden = false;

  private player: HTMLAudioElement | null = null;
  private queue: string[] = [];
  private track: string | null = null;
  private trackUrl: string | null = null;
  /** Tracks that failed to load in a row (offline and not cached): stop trying after a lap. */
  private failures = 0;
  private loading = false;

  constructor(private settings: SoundSettings = DEFAULT_SOUND) {}

  /** Call from a user gesture. Creates the context and the sounds on the first call. */
  unlock(): void {
    if (this.ctx) {
      // 'interrupted' is iOS's own state after a call or a trip to the background.
      if (this.ctx.state !== 'running' && !this.hidden) void this.ctx.resume().catch(() => {});
      this.syncMusic();
      return;
    }
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.fx = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.crowdGain = ctx.createGain();
    this.crowdGain.connect(ctx.destination);
    this.fx.connect(ctx.destination);
    this.musicGain.connect(ctx.destination);
    for (const kind of [
      'click',
      'strike',
      'miscue',
      'cushion',
      'jaw',
      'drop',
      'knock',
      'net',
    ] as SoundKind[]) {
      const data = synth(kind, ctx.sampleRate);
      const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
      b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      this.buffers.set(`synth/${kind}`, [{ buffer: b }]);
    }
    // Every set, so the first shot on any table already has its own sounds (they're small).
    for (const set of Object.keys(SAMPLES) as SoundSet[]) this.load(set);
    this.setupMusic(ctx);
    this.apply();
  }

  /** The table's sound set. */
  useSet(set: SoundSet): void {
    this.soundSet = set;
  }

  private load(set: SoundSet): void {
    const ctx = this.ctx;
    if (!ctx || this.loaded.has(set)) return;
    this.loaded.add(set);
    for (const kind of Object.keys(SAMPLES[set]) as SoundKind[]) {
      void Promise.all(
        sampleFiles(set, kind).map(({ path, hard }) =>
          fetch(asset(path))
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
            // The callback form: older Safari has no promise from decodeAudioData.
            .then((data) => new Promise<AudioBuffer>((ok, fail) => void ctx.decodeAudioData(data, ok, fail)))
            .then((buffer): Take => (hard === undefined ? { buffer } : { buffer, hard }))
            .catch(() => null),
        ),
      ).then((takes) => {
        const got = takes.filter((t): t is Take => t !== null);
        if (got.length) this.buffers.set(`${set}/${kind}`, got);
      });
    }
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  set(settings: SoundSettings): void {
    this.settings = settings;
    this.apply();
  }

  /**
   * The app went to the background or came back. Suspending the context stops the effects
   * where they are, and the music pauses; coming back picks up from there. Where a browser
   * won't resume without a gesture, the next touch does it through unlock().
   */
  setHidden(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    if (hidden) {
      // Cut the shot's sounds rather than leave them to finish on return.
      for (const v of this.voices) v.src.stop();
      this.voices = [];
      void ctx.suspend().catch(() => {});
    } else void ctx.resume().catch(() => {});
    this.syncMusic();
  }

  private apply(): void {
    if (!this.fx || !this.musicGain || !this.crowdGain || !this.ctx) return;
    const on = this.settings.muted ? 0 : 1;
    this.fx.gain.setTargetAtTime(this.settings.effects * on, this.ctx.currentTime, 0.02);
    this.musicGain.gain.setTargetAtTime(this.settings.music * MUSIC_LEVEL * on, this.ctx.currentTime, 0.3);
    this.crowdGain.gain.setTargetAtTime(this.settings.crowd * CROWD_LEVEL * on, this.ctx.currentTime, 0.05);
    this.syncMusic();
  }

  /**
   * One of the kind's takes from the table's set (see takeKeys):
   * soft or hard to suit the hit where the set has both, and not the same one twice running
   * where there is a choice.
   */
  private take(kind: SoundKind, force: number): Take | undefined {
    const key = takeKeys(this.soundSet, kind).find((k) => this.buffers.has(k));
    const takes = key ? this.buffers.get(key)! : [];
    if (!takes.length) return undefined;
    const hard = wantHard(force);
    const suited = takes.filter((t) => t.hard === undefined || t.hard === hard);
    const fit = suited.length ? suited : takes;
    const last = this.lastTake.get(key!);
    const pool = fit.length > 1 ? fit.filter((t) => t !== last) : fit;
    const t = pool[Math.floor(Math.random() * pool.length)]!;
    this.lastTake.set(key!, t);
    return t;
  }

  play(cue: SoundCue): void {
    const ctx = this.ctx;
    const take = this.take(cue.kind, cue.force);
    if (!ctx || !take || !this.fx || ctx.state !== 'running' || cue.gain <= 0) return;
    const now = ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= VOICES) {
      // Drop the quietest, unless this one is quieter still.
      const quietest = this.voices.reduce((a, b) => (b.gain < a.gain ? b : a));
      if (quietest.gain >= cue.gain) return;
      quietest.src.stop();
      this.voices.splice(this.voices.indexOf(quietest), 1);
    }
    const buffer = take.buffer;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    // A touch of variation between otherwise identical hits.
    const pitch = cue.pitch * (0.98 + Math.random() * 0.04);
    src.playbackRate.value = pitch;
    const g = ctx.createGain();
    g.gain.value = cue.gain * (SET_LEVEL[this.soundSet][cue.kind] ?? 1);
    let out: AudioNode = src;
    if (cue.kind === 'click' && cue.gain < 0.8 && take.hard !== false) {
      // Gentle contacts are duller as well as quieter, not just a turned-down crack (a soft
      // recording is already dull; a hard one, playing for a gentle hit, needs it).
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2500 + 14000 * cue.gain * cue.gain;
      out = src.connect(lp);
    }
    out.connect(g).connect(this.fx);
    src.start(now);
    this.voices.push({ src, gain: cue.gain, end: now + buffer.duration / pitch });
  }

  // -------------------------------------------------------------------------------------------
  // The crowd

  /**
   * How many people are in the room. Their sounds take a moment to make (crowd.worker.ts), so they
   * are made when the room changes or sound starts, not when the crowd first claps.
   */
  setCrowd(people: number): void {
    const size = crowdSize(people);
    if (!this.ctx || size === this.crowdOf) return;
    this.crowdOf = size;
    this.crowdMade = null;
    this.stopCrowd();
    if (!size) return;
    if (!this.crowdWorker) {
      try {
        this.crowdWorker = new Worker(new URL('./crowd.worker.ts', import.meta.url), { type: 'module' });
      } catch {
        // No workers here: the crowd is seen and not heard.
        return;
      }
      this.crowdWorker.onmessage = (e: MessageEvent<{ size: number; sounds: CrowdSounds }>) => {
        // The room may have changed again meanwhile.
        if (e.data.size === this.crowdOf) this.crowdMade = e.data.sounds;
      };
    }
    this.crowdWorker.postMessage({ size, rate: CROWD_RATE } satisfies CrowdJob);
  }

  /** What the crowd is doing now (game/crowd.ts): called each frame while it does anything. */
  crowd(pose: { clap: number; rise: number; gasp: number }): void {
    // Half the crowd clapping is well over half as loud.
    this.loop('applause', Math.sqrt(pose.clap) * Math.min(1, pose.clap * 4));
    this.loop('cheer', pose.rise);
    if (pose.gasp > 0 && !this.gasping) this.ooh();
    this.gasping = pose.gasp > 0;
  }

  private crowdSource(sound: Stereo, level: number): { src: AudioBufferSourceNode; gain: GainNode } | null {
    const ctx = this.ctx;
    if (!ctx || !this.crowdGain || ctx.state !== 'running') return null;
    const buffer = ctx.createBuffer(2, sound[0].length, CROWD_RATE);
    sound.forEach((x, i) => buffer.copyToChannel(x as Float32Array<ArrayBuffer>, i));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = level;
    src.connect(gain).connect(this.crowdGain);
    return { src, gain };
  }

  /** Sets a loop's loudness (0 … 1), starting it when it is first heard and stopping it at 0. */
  private loop(kind: 'applause' | 'cheer', level: number): void {
    const ctx = this.ctx;
    const going = this.loops.get(kind);
    if (!ctx) return;
    if (going) {
      going.gain.gain.setTargetAtTime(level * crowdLevel(this.crowdOf), ctx.currentTime, 0.05);
      if (level <= 0) {
        going.src.stop(ctx.currentTime + 0.4);
        this.loops.delete(kind);
      }
      return;
    }
    const sound = this.crowdMade?.[kind];
    if (level <= 0 || !sound) return;
    const made = this.crowdSource(sound, 0);
    if (!made) return;
    made.src.loop = true;
    // Not from the same clap every time.
    made.src.start(0, Math.random() * (sound[0].length / CROWD_RATE));
    this.loops.set(kind, made);
  }

  private ooh(): void {
    if (this.crowdMade) this.crowdSource(this.crowdMade.ooh, crowdLevel(this.crowdOf))?.src.start();
  }

  private stopCrowd(): void {
    for (const kind of [...this.loops.keys()]) this.loop(kind, 0);
  }

  // -------------------------------------------------------------------------------------------
  // Music

  private setupMusic(ctx: AudioContext): void {
    if (typeof Audio === 'undefined' || !ctx.createMediaElementSource || !this.musicGain) return;
    const el = new Audio();
    el.preload = 'auto';
    // Routed through the context so its level follows the settings (iOS ignores el.volume)
    // and so suspending the context silences it too.
    try {
      ctx.createMediaElementSource(el).connect(this.musicGain);
    } catch {
      return;
    }
    el.addEventListener('ended', () => void this.nextTrack());
    el.addEventListener('error', () => {
      if (this.trackUrl) this.failed();
    });
    this.player = el;
    // Back online after a lap of failures: try again.
    window.addEventListener('online', () => {
      this.failures = 0;
      this.syncMusic();
    });
    void this.nextTrack();
  }

  private get musicWanted(): boolean {
    return !this.hidden && !this.settings.muted && this.settings.music > 0;
  }

  /** Plays or pauses the music to match the settings and visibility. */
  private syncMusic(): void {
    const el = this.player;
    if (!el) return;
    if (!this.musicWanted) {
      if (!el.paused) el.pause();
    } else if (el.paused && this.trackUrl) {
      // Refused without a gesture on some browsers; the next touch calls this again.
      void el.play().catch(() => {});
    } else if (!this.trackUrl && !this.loading && this.failures < TRACKS.length) {
      void this.nextTrack();
    }
  }

  /**
   * Fetches the next track whole and plays it from memory. A whole response (not the ranges
   * an audio element asks for) is what the service worker can cache, so music plays offline
   * once heard.
   */
  private async nextTrack(): Promise<void> {
    const el = this.player;
    if (!el || this.loading) return;
    if (!this.queue.length) this.queue = shuffled(TRACKS, this.track ?? undefined);
    const name = this.queue.shift()!;
    this.track = name;
    this.loading = true;
    let blob: Blob | null = null;
    try {
      const r = await fetch(asset(`music/${name}.mp3`));
      if (r.ok) blob = await r.blob();
    } catch {
      blob = null;
    }
    this.loading = false;
    if (this.trackUrl) URL.revokeObjectURL(this.trackUrl);
    this.trackUrl = null;
    if (!blob) {
      this.failed();
      return;
    }
    this.failures = 0;
    this.trackUrl = URL.createObjectURL(blob);
    el.src = this.trackUrl;
    this.syncMusic();
  }

  private failed(): void {
    if (this.trackUrl) URL.revokeObjectURL(this.trackUrl);
    this.trackUrl = null;
    // Try the next one, unless a whole lap has failed (offline before any were cached).
    if (++this.failures < TRACKS.length) void this.nextTrack();
  }
}
