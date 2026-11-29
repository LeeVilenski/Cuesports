import { Rng } from '@cuesports/shared';
import type { RoomId } from '../../game/rooms';
import * as art from './art';
import { accentFor, BRAND, mix, WORDMARK } from './brand';
import { RoomBuilder, type BuiltRoom, type TableFootprint } from './builder';
import {
  chairs,
  chandelier,
  cornerTowers,
  otherTable,
  picture,
  sconce,
  seated,
  shell,
  stand,
  standing,
  tableLamp,
  vault,
  windowPane,
} from './parts';

/**
 * The rooms, from a local pub to a full arena. Each is sized round the table it holds (so a snooker
 * table gets the same space to play in as a pool table) and keeps the floor round the table clear
 * for the players and their chairs.
 */

export interface RoomMood {
  /** Background and fog colour. */
  bg: string;
  fog: [number, number];
  /** Hemisphere fill on the table and players. */
  hemi: number;
  /** The table lights. */
  light: string;
  power: number;
  /** Furthest the free camera may orbit, to stay inside the room. */
  orbit: number;
}

export interface Room extends BuiltRoom {
  id: RoomId;
  mood: RoomMood;
}

export interface RoomOptions {
  /** Picks the variation (which pub, whose portraits, who's in the crowd). */
  seed: number;
  /** 0.5 … 1. */
  detail: number;
  /** The venue's name, for its signs. */
  name?: string;
  /** What's on: for the screens. */
  event?: string;
}

type Make = (t: TableFootprint, o: RoomOptions) => { b: RoomBuilder; mood: Omit<RoomMood, 'orbit'> };

const PI = Math.PI;
const HALF = Math.PI / 2;

export function buildRoom(id: RoomId, t: TableFootprint, o: RoomOptions): Room {
  const { b, mood } = MAKERS[id](t, o);
  const built = b.build();
  return { ...built, id, mood: { ...mood, orbit: Math.min(8, Math.min(b.X, b.Y) - 0.4) } };
}

export const PUB_NAMES = [
  'The Fox & Hounds',
  'The Crown',
  'The Old Bell',
  'The Plough',
  'The White Hart',
  'The Kings Head',
  'The Ship',
  'The Rose & Crown',
  'The Wheatsheaf',
  'The Coach House',
  'The Black Horse',
  'The Anchor',
];

const PUB_PALETTES = [
  {
    high: '#5e1a1c',
    ink: '#6c2224',
    wood: '#3a2213',
    carpet: ['#3d0f16', '#7a5a26', '#a07a2e'],
    leather: '#5a1a16',
  },
  {
    high: '#1d3a2a',
    ink: '#24452f',
    wood: '#2e1c10',
    carpet: ['#14261c', '#6a5a2a', '#8a2a2a'],
    leather: '#3a2a18',
  },
  {
    high: '#1c2742',
    ink: '#24304f',
    wood: '#3d2817',
    carpet: ['#1a1e3a', '#7a6a3a', '#9a3a2a'],
    leather: '#4a1a1a',
  },
  {
    high: '#7a5b2a',
    ink: '#6e5124',
    wood: '#2c1a0e',
    carpet: ['#4a1a12', '#8a6a2a', '#2a4a6a'],
    leather: '#1f3a2a',
  },
];

// -----------------------------------------------------------------------------------------------
// The pub

const pub: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const X = Math.max(5.2, t.hx + 3.4);
  const Y = Math.max(4.4, t.hy + 3.6);
  const b = new RoomBuilder(X, Y, 2.7, t, rng, o.detail);
  const p = PUB_PALETTES[o.name === 'The Red Lion' ? 0 : rng.int(PUB_PALETTES.length)]!;
  const name = o.name ?? PUB_NAMES[rng.int(PUB_NAMES.length)]!;
  b.ambient.setRGB(0.15, 0.1, 0.065);
  b.sky = 0.1;
  b.focus = 0.3;
  b.reach = 5;
  // The carpet's pattern kept close to its ground: busy carpet shimmers on a phone.
  const [cg, cl, cm] = p.carpet as [string, string, string];
  const carpet = b.texMat(
    b.tile(b.tex(256, 256, art.carpet(cg, mix(cl, cg, 0.4), mix(cm, cg, 0.4), rng, rng.int(2))), 0.9),
  );
  const panels = b.texMat(b.tile(b.tex(256, 128, art.panelling(p.wood, 2)), 1.2, 1.0));
  const paper = b.texMat(b.tile(b.tex(128, 128, art.wallpaper(p.high, p.ink, rng.next() < 0.5)), 0.5));
  shell(b, { floor: carpet, low: panels, high: paper, dado: 1.0, trim: '#24140a', ceiling: '#cdbf9f' });
  // Beams.
  for (let x = -X + 0.7; x < X; x += 1.35)
    b.box(0.16, 2 * Y, 0.2, x, 0, b.H - 0.2, { color: '#2a180c', hang: true });

  // The bar, along the back wall.
  b.onWall('N', (len) => {
    const bl = Math.min(5.6, len - 2.6);
    b.panel(bl, 1.1, 0, 0.02, 1.65, HALF, {
      mat: b.texMat(b.tex(512, 160, art.backBar(rng))),
      glow: true,
      color: '#d8d8d8',
    });
    b.box(bl, 0.4, 0.95, 0, 0.22, 0, { color: p.wood });
    b.box(bl + 0.1, 0.62, 1.04, 0, 1.3, 0, { color: p.wood });
    b.box(bl + 0.2, 0.74, 0.05, 0, 1.3, 1.04, { color: '#1c0f07' });
    b.box(bl + 0.2, 0.04, 0.04, 0, 1.7, 0.2, { color: '#b08a3a' });
    for (let i = 0; i < 5; i++) {
      const x = -0.9 + i * 0.45;
      b.cyl(0.025, 0.03, 0.28, x, 1.2, 1.09, { color: '#c0a060' }, 8);
      b.box(0.05, 0.05, 0.2, x, 1.2, 1.37, { color: ['#1a1a1a', '#e8e0d0', '#7a1a1a'][i % 3]! });
      b.box(0.08, 0.01, 0.1, x, 1.17, 1.42, {
        color: ['#d8a020', '#2a6ad0', '#c03020', '#e8e8e8', '#20a060'][i]!,
        glow: true,
      });
    }
    for (let i = 0; i < 3; i++)
      b.cyl(0.035, 0.03, 0.15, 1.2 + i * 0.4, 1.35, 1.09, { color: '#c9821c', glow: true }, 8);
    b.panel(2.4, 0.36, 0, 0.03, 2.43, HALF, {
      mat: b.texMat(
        b.tex(
          512,
          80,
          art.sign(name.toUpperCase(), '#d8b25a', '#160c05', 'bold 54px Georgia, serif', '#8a6a2a'),
        ),
      ),
    });
    for (let i = 0; i < Math.floor(bl / 0.75); i++) {
      const x = -bl / 2 + 0.4 + i * 0.75;
      b.cyl(0.025, 0.025, 0.72, x, 1.95, 0, { color: '#2a2a2a' }, 6);
      b.cyl(0.17, 0.17, 0.06, x, 1.95, 0.72, { color: p.leather }, 12);
    }
    b.lamp(0, 1.0, 2.25, '#ffcf8a', 0.9, 2.2);
    sconce(b, -len / 2 + 0.7, 1.9, '#ffcf8a');
    sconce(b, len / 2 - 0.7, 1.9, '#ffcf8a');
  });

  // Darts at one end; a fire or a jukebox at the other.
  const dartsWest = rng.next() < 0.5;
  b.onWall(dartsWest ? 'W' : 'E', (len) => {
    const u = len * 0.18;
    b.box(0.66, 0.07, 0.66, u, 0, 1.4, { color: '#24140a' });
    b.disc(0.23, u, 0.075, 1.73, HALF, { mat: b.texMat(b.tex(256, 256, art.dartboard())) }, 28);
    b.panel(0.5, 0.7, u + 0.8, 0.02, 1.6, HALF, { color: '#1c201c' });
    b.box(0.62, 0.05, 0.012, u, 2.37, 0, { color: '#b08a3a' });
    b.lamp(u, 0.6, 2.2, '#fff0d0', 0.4, 1.1);
    picture(b, -len * 0.25, 1.6, 0.6, 0.45, b.texMat(b.tex(128, 96, art.portrait(rng))), '#2a180c');
    sconce(b, -len / 2 + 0.6, 1.9, '#ffcf8a');
  });
  b.onWall(dartsWest ? 'E' : 'W', (len) => {
    if (rng.next() < 0.6) {
      b.box(1.6, 0.35, b.H, 0, 0.17, 0, { color: p.high });
      b.box(1.25, 0.14, 1.05, 0, 0.4, 0, { color: '#6a5e50' });
      b.panel(0.66, 0.58, 0, 0.475, 0.37, HALF, { color: '#080605' });
      b.panel(0.5, 0.3, 0, 0.48, 0.2, HALF, { mat: b.texMat(b.tex(128, 80, art.fire(rng))), glow: true });
      b.box(1.45, 0.28, 0.07, 0, 0.42, 1.05, { color: p.wood });
      picture(
        b,
        0,
        1.75,
        0.8,
        0.5,
        b.texMat(b.tex(128, 96, art.nightWindow(1, 1, '#4a5a6a', '#8a9aaa'))),
        '#b08a3a',
      );
      b.lamp(0, 0.9, 0.35, '#ff7a20', 0.7, 1.3);
    } else {
      b.box(0.8, 0.6, 1.5, 0, 0.3, 0, { color: '#3a1a0a' });
      b.panel(0.66, 0.9, 0, 0.61, 0.95, HALF, {
        mat: b.texMat(b.tex(128, 180, art.screen('Jukebox', '50p a song', '#ff60c0'))),
        glow: true,
      });
      b.lamp(0, 0.9, 1.0, '#ff60c0', 0.4, 1.2);
    }
    for (const s of [-1, 1])
      picture(
        b,
        s * len * 0.3,
        1.65,
        0.45,
        0.6,
        b.texMat(
          b.tex(
            96,
            128,
            art.poster(s < 0 ? 'POOL NIGHT' : 'QUIZ', s < 0 ? 'THURSDAYS' : 'SUNDAYS 8PM', rng.int(360)),
          ),
        ),
        '#111',
      );
  });

  // Windows and booths along the front.
  b.onWall('S', (len) => {
    const n = Math.max(2, Math.floor(len / 2.4));
    const glass = b.texMat(b.tex(128, 128, art.nightWindow(2, 3, '#1a2238', '#5a4a30', true)));
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + ((i + 0.5) * len) / n;
      windowPane(b, u, 1.6, 1.1, 1.1, glass, '#1c0f07', { brightness: '#c8c0b0' });
      b.box(1.7, 0.5, 0.45, u, 0.28, 0, { color: p.leather });
      b.box(1.7, 0.12, 0.5, u, 0.06, 0.45, { color: p.leather });
      b.cyl(0.32, 0.32, 0.04, u, 1.0, 0.7, { color: '#2a180c' }, 14);
      b.cyl(0.04, 0.2, 0.7, u, 1.0, 0, { color: '#151515' }, 8);
      for (let k = 0; k < 2; k++)
        b.cyl(0.035, 0.03, 0.14, u - 0.1 + k * 0.2, 0.95, 0.74, { color: '#c9821c', glow: true }, 8);
      if (rng.next() < 0.5 * o.detail) {
        seated(b, u - 0.4, 0.3, 0.45, HALF);
        if (rng.next() < 0.6) seated(b, u + 0.4, 0.3, 0.45, HALF);
      }
      sconce(b, u + len / n / 2, 1.9, '#ffcf8a', 0.3);
    }
  });
  // A couple of regulars at the bar.
  for (let i = 0; i < Math.round(2 * o.detail); i++)
    standing(b, -1.5 + i * 2.6, Y - 2.1, -HALF + rng.range(-0.4, 0.4));
  tableLamp(b, 'shades', { shade: rng.next() < 0.5 ? '#1f5a32' : '#6a1a1a', frame: '#6a5020' });
  return { b, mood: { bg: '#140c06', fog: [9, 22], hemi: 0.26, light: '#ffd9a8', power: 2.3 } };
};

// -----------------------------------------------------------------------------------------------
// The pool club: a row of tables under their lamps.

const club: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const X = Math.max(5.6, t.hx + 3.6);
  const gap = 2 * t.hy + 2.9;
  const Y = gap + t.hy + 1.6;
  const b = new RoomBuilder(X, Y, 3.0, t, rng, o.detail);
  b.ambient.setRGB(0.06, 0.065, 0.075);
  b.sky = 0.1;
  b.focus = 0.2;
  b.reach = 6;
  const floor = b.texMat(b.tile(b.tex(128, 128, art.fleck('#2a3040', rng, 2500, 2)), 1));
  const low = b.texMat(b.tile(b.tex(128, 128, art.fleck('#1d2a24', rng, 1500)), 1));
  const high = b.texMat(b.tile(b.tex(128, 128, art.fleck('#3a4743', rng, 1500)), 1));
  const ceil = b.texMat(b.tile(b.tex(128, 128, art.fleck('#222326', rng, 800, 2)), 1.2));
  shell(b, { floor, low, high, dado: 1.1, trim: '#0e0e0e', ceiling: ceil });
  const cloths = ['#1f5a9a', '#1d6b3a', '#7a1f2a', '#2a6a6a'];
  for (const s of [-1, 1])
    otherTable(b, 0, s * gap, {
      cloth: cloths[rng.int(4)]!,
      wood: '#1a1410',
      covered: rng.next() < 0.25,
      shade: '#1a1a1a',
    });
  const name = o.name ?? 'Corner Pocket';
  b.onWall('E', (len) => {
    b.panel(2.6, 0.7, 0, 0.04, 2.2, HALF, {
      mat: b.texMat(b.tex(512, 140, art.neon(name.replace(/ Club$/, ''), '#ff3c8a'))),
      glow: true,
    });
    b.lamp(0, 0.6, 2.2, '#ff3c8a', 0.5, 1.6);
    picture(b, -len * 0.3, 1.55, 0.9, 0.36, b.texMat(b.tex(256, 100, art.markerBoard())), '#2a1a0c');
    picture(
      b,
      len * 0.3,
      1.6,
      0.5,
      0.7,
      b.texMat(b.tex(100, 140, art.poster('9-BALL OPEN', 'FRIDAYS', 210))),
      '#111',
    );
  });
  b.onWall('W', (len) => {
    // The counter and the drinks fridge.
    b.box(2.4, 0.6, 1.05, -len * 0.18, 0.9, 0, { color: '#2a2a2e' });
    b.box(2.5, 0.7, 0.04, -len * 0.18, 0.9, 1.05, { color: '#111' });
    b.box(0.8, 0.6, 1.9, len * 0.12, 0.3, 0, { color: '#d8d8d8' });
    b.panel(0.64, 1.5, len * 0.12, 0.61, 1.05, HALF, {
      mat: b.texMat(b.tex(64, 160, art.backBar(rng))),
      glow: true,
      color: '#c8e8ff',
    });
    b.lamp(len * 0.12, 1.0, 1.1, '#bfe0ff', 0.4, 1.2);
    b.lamp(-len * 0.18, 1.4, 2.4, '#fff1d6', 0.5, 1.6);
    picture(
      b,
      -len * 0.18,
      2.1,
      1.4,
      0.5,
      b.texMat(
        b.tex(256, 90, art.sign('TABLES £6 / HOUR', '#ffd34d', '#151515', 'bold 46px Arial, sans-serif')),
      ),
      '#111',
      true,
    );
  });
  for (const side of ['N', 'S'] as const) {
    b.onWall(side, (len) => {
      // A cue rack, benches and the odd poster.
      b.box(1.2, 0.06, 0.12, -len * 0.25, 0.03, 1.55, { color: '#3a2414' });
      b.box(1.2, 0.1, 0.06, -len * 0.25, 0.05, 0.12, { color: '#3a2414' });
      for (let i = 0; i < 9; i++)
        b.cyl(
          0.008,
          0.015,
          1.45,
          -len * 0.25 - 0.5 + i * 0.125,
          0.07,
          0.15,
          { color: i % 3 ? '#c8a878' : '#2a1a10' },
          5,
        );
      b.box(2.6, 0.45, 0.45, len * 0.15, 0.25, 0, { color: '#1a1a1a' });
      if (rng.next() < 0.7 * o.detail) seated(b, len * 0.15 - 0.5, 0.28, 0.45, HALF);
      picture(
        b,
        len * 0.38,
        1.7,
        0.5,
        0.7,
        b.texMat(
          b.tex(
            100,
            140,
            art.poster(
              side === 'N' ? 'LEAGUE NIGHT' : 'KILLER',
              side === 'N' ? 'TUESDAYS' : 'SATURDAYS',
              rng.int(360),
            ),
          ),
        ),
        '#111',
      );
      b.disc(0.16, -len * 0.45, 0.03, 2.3, HALF, { color: '#f0f0f0' }, 20);
    });
  }
  // Someone playing on the next table.
  if (o.detail > 0.6) standing(b, -t.hx - 0.4, gap, 0);
  tableLamp(b, 'shades', { shade: '#1a1a1a', frame: '#1a1a1a' });
  return { b, mood: { bg: '#07090a', fog: [10, 26], hemi: 0.14, light: '#fff1dc', power: 2.6 } };
};

// -----------------------------------------------------------------------------------------------
// The sports and social club: oak, honours, trophies.

const social: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const X = Math.max(5.6, t.hx + 3.6);
  const Y = Math.max(4.8, t.hy + 3.8);
  const b = new RoomBuilder(X, Y, 3.1, t, rng, o.detail);
  b.ambient.setRGB(0.11, 0.09, 0.065);
  b.focus = 0.3;
  b.reach = 5;
  const floor = b.texMat(b.tile(b.tex(256, 256, art.planks('#6b4423', rng, 8, true)), 1.2));
  const oak = b.texMat(b.tile(b.tex(256, 160, art.panelling('#4a2c16', 2)), 1.1, 1.3));
  const green = b.texMat(b.tile(b.tex(128, 128, art.fleck('#23382b', rng, 1200)), 1));
  shell(b, { floor, low: oak, high: green, dado: 1.3, trim: '#2a180a', ceiling: '#cfc4a8' });
  for (const side of ['N', 'S', 'E', 'W'] as const)
    b.onWall(side, (len) => b.box(len, 0.04, 0.05, 0, 0.02, 2.4, { color: '#2a180a' }));
  const name = o.name ?? 'The Cannon Room';
  b.onWall('N', (len) => {
    picture(
      b,
      0,
      2.05,
      1.9,
      1.25,
      b.texMat(b.tex(512, 340, art.honours(`${name.toUpperCase()} CHAMPIONS`, rng))),
      '#2a180a',
    );
    for (const s of [-1, 1]) {
      picture(b, s * 1.7, 1.95, 0.5, 0.38, b.texMat(b.tex(128, 96, art.portrait(rng))), '#111');
      sconce(b, s * 1.25, 2.2, '#ffd9a0', 0.35);
    }
    // The bar hatch.
    b.box(1.4, 0.1, 0.06, len / 2 - 1.2, 0.05, 1.05, { color: '#2a180a' });
    b.panel(1.2, 0.8, len / 2 - 1.2, 0.02, 1.5, HALF, {
      mat: b.texMat(b.tex(256, 170, art.backBar(rng))),
      glow: true,
      color: '#b0a090',
    });
    b.lamp(len / 2 - 1.2, 0.6, 1.6, '#ffcf8a', 0.5, 1.3);
  });
  b.onWall('W', (len) => {
    // The trophy cabinet.
    b.box(2.2, 0.45, 2.0, 0, 0.22, 0, { color: '#2a180a' });
    b.panel(2.0, 1.4, 0, 0.455, 1.25, HALF, { color: '#3a4038', glow: true });
    for (let s = 0; s < 3; s++) {
      const z = 0.6 + s * 0.48;
      b.box(2.0, 0.3, 0.025, 0, 0.3, z, { color: '#c8c8c0' });
      for (let i = 0; i < 5; i++) {
        const x = -0.8 + i * 0.4 + rng.range(-0.05, 0.05);
        const h = 0.18 + rng.next() * 0.18;
        b.box(0.08, 0.08, 0.04, x, 0.3, z + 0.025, { color: '#1a1a1a' });
        b.cyl(0.012, 0.012, h * 0.4, x, 0.3, z + 0.065, { color: '#d4af37' }, 6);
        b.cyl(
          0.07,
          0.03,
          h * 0.5,
          x,
          0.3,
          z + 0.065 + h * 0.4,
          { color: rng.next() < 0.7 ? '#d4af37' : '#c0c0c8' },
          10,
        );
      }
    }
    b.lamp(0, 0.8, 1.6, '#fff0d0', 0.5, 1.4);
    picture(b, -len * 0.3, 1.8, 0.6, 0.45, b.texMat(b.tex(128, 96, art.portrait(rng))), '#b08a3a');
    picture(b, len * 0.3, 1.8, 0.6, 0.45, b.texMat(b.tex(128, 96, art.portrait(rng))), '#b08a3a');
  });
  b.onWall('E', (len) => {
    picture(b, 0, 1.6, 1.4, 0.5, b.texMat(b.tex(256, 92, art.markerBoard())), '#2a180a');
    b.box(1.2, 0.06, 0.12, len * 0.3, 0.03, 1.55, { color: '#3a2414' });
    for (let i = 0; i < 8; i++)
      b.cyl(0.008, 0.015, 1.45, len * 0.3 - 0.45 + i * 0.13, 0.07, 0.15, { color: '#c8a878' }, 5);
    b.disc(0.17, -len * 0.3, 0.03, 2.1, HALF, { color: '#f0eadc' }, 20);
    sconce(b, -len * 0.3, 2.6, '#ffd9a0', 0.3);
  });
  // Raised settees along the front: the members watch from here.
  b.onWall('S', (len) => {
    const w = Math.min(len - 2, 6);
    b.box(w, 1.0, 0.3, 0, 0.5, 0, { color: '#2a180a' });
    b.box(w, 0.55, 0.42, 0, 0.35, 0.3, { color: '#1e3a26' });
    b.box(w, 0.14, 0.55, 0, 0.07, 0.72, { color: '#1e3a26' });
    for (let i = 0; i < Math.floor(w / 0.7); i++)
      if (rng.next() < 0.55 * o.detail) seated(b, -w / 2 + 0.35 + i * 0.7, 0.4, 0.72, HALF);
    for (const s of [-1, 1]) sconce(b, s * len * 0.35, 2.0, '#ffd9a0', 0.35);
  });
  tableLamp(b, 'canopy', { frame: '#3a2414', warm: '#fff0d8' });
  return { b, mood: { bg: '#0f0b07', fog: [10, 24], hemi: 0.2, light: '#fff0d8', power: 2.5 } };
};

// -----------------------------------------------------------------------------------------------
// The billiard café.

const cafe: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const X = Math.max(5.6, t.hx + 3.6);
  const Y = Math.max(4.7, t.hy + 3.6);
  const b = new RoomBuilder(X, Y, 3.3, t, rng, o.detail);
  b.ambient.setRGB(0.15, 0.12, 0.09);
  b.focus = 0.35;
  b.reach = 5;
  // Softer tiles than black and white: high-contrast checks flicker as the camera moves.
  const floor = b.texMat(b.tile(b.tex(128, 128, art.checker('#b5aa91', '#4a4038')), 1.6));
  const low = b.texMat(b.tile(b.tex(256, 128, art.panelling('#3a1e10', 3)), 1.4, 1.0));
  const high = b.texMat(b.tile(b.tex(128, 128, art.fleck('#cdbf9f', rng, 800)), 1));
  shell(b, { floor, low, high, dado: 1.0, trim: '#2a1408', ceiling: '#d8ccb0' });
  for (const side of ['N', 'S', 'E', 'W'] as const)
    b.onWall(side, (len) => b.box(len, 0.14, 0.18, 0, 0.07, b.H - 0.18, { color: '#e8dcc0' }));
  const name = (o.name ?? 'Café Carambole').toUpperCase();
  b.onWall('S', (len) => {
    // The shop front: big windows on the street, the name in gold the right way round outside.
    const glass = b.texMat(
      b.tex(256, 256, (g, w, h) => {
        art.nightWindow(1, 1, '#0c1426', '#3b2a1a')(g, w, h);
        for (let i = 0; i < 5; i++) {
          g.fillStyle = `rgba(255,200,120,${0.3 + rng.next() * 0.4})`;
          g.beginPath();
          g.arc(rng.next() * w, h * (0.55 + rng.next() * 0.3), 4 + rng.next() * 8, 0, Math.PI * 2);
          g.fill();
        }
        g.save();
        g.scale(-1, 1);
        g.fillStyle = 'rgba(216,178,90,0.9)';
        g.font = 'bold 26px Georgia, serif';
        g.textAlign = 'center';
        g.fillText(name, -w / 2, h * 0.3);
        g.restore();
      }),
    );
    const n = Math.max(2, Math.floor(len / 3));
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + ((i + 0.5) * len) / n;
      windowPane(b, u, 1.75, 2.0, 2.1, glass, '#1a0e06', { brightness: '#b8b0a0' });
      for (const s of [-1, 1]) {
        const x = u + s * 0.6;
        b.cyl(0.3, 0.3, 0.03, x, 0.9, 0.74, { color: '#efeae0' }, 16);
        b.cyl(0.025, 0.025, 0.74, x, 0.9, 0, { color: '#1a1a1a' }, 6);
        b.cyl(0.2, 0.2, 0.02, x, 0.9, 0, { color: '#1a1a1a' }, 10);
        b.cyl(0.035, 0.03, 0.09, x, 0.9, 0.77, { color: '#f0f0f0' }, 8);
        if (rng.next() < 0.5 * o.detail) seated(b, x + 0.45, 0.9, 0.45, PI);
        b.box(0.4, 0.4, 0.04, x - 0.45, 0.9, 0.45, { color: '#2a1408' });
        b.box(0.05, 0.4, 0.45, x - 0.66, 0.9, 0.47, { color: '#2a1408' });
        b.box(0.3, 0.3, 0.45, x - 0.45, 0.9, 0, { color: '#2a1408' });
      }
    }
  });
  b.onWall('N', (len) => {
    // The counter, the espresso machine and the cakes.
    b.box(4.0, 0.65, 1.05, -len * 0.15, 1.0, 0, { color: '#3a1e10' });
    b.box(4.1, 0.75, 0.05, -len * 0.15, 1.0, 1.05, { color: '#d8d0c0' });
    b.box(0.7, 0.45, 0.45, -len * 0.15 - 1.0, 1.0, 1.1, { color: '#b8b8c0' });
    b.box(0.6, 0.02, 0.2, -len * 0.15 - 1.0, 0.77, 1.3, { color: '#d02020', glow: true });
    b.box(1.0, 0.55, 0.4, -len * 0.15 + 0.8, 1.0, 1.1, { color: '#fff0d8', glow: true });
    b.panel(3.6, 1.1, -len * 0.15, 0.02, 1.85, HALF, {
      mat: b.texMat(b.tex(512, 160, art.backBar(rng))),
      glow: true,
      color: '#c8c0b0',
    });
    b.lamp(-len * 0.15, 1.2, 2.3, '#ffd9a0', 0.8, 2.0);
    picture(
      b,
      len * 0.3,
      1.9,
      1.4,
      1.0,
      b.texMat(b.tex(128, 96, art.fleck('#7a8a9a', rng, 300))),
      '#b08a3a',
      true,
    );
  });
  for (const side of ['E', 'W'] as const)
    b.onWall(side, (len) => {
      picture(
        b,
        0,
        2.0,
        0.7,
        1.0,
        b.texMat(
          b.tex(
            140,
            200,
            art.poster(
              side === 'E' ? 'CARAMBOLE' : 'TROIS BANDES',
              side === 'E' ? 'GRAND PRIX' : 'CHAMPIONNAT',
              side === 'E' ? 20 : 200,
            ),
          ),
        ),
        '#b08a3a',
      );
      for (const s of [-1, 1]) sconce(b, s * len * 0.3, 2.2, '#ffd9a0', 0.35);
    });
  for (const [x, y] of [
    [-X + 1.4, Y - 2.4],
    [X - 1.4, Y - 2.4],
    [-X + 1.4, -Y + 2.4],
    [X - 1.4, -Y + 2.4],
  ] as const) {
    b.ball(0.15, x, y, b.H - 0.95, { color: '#fff2d8', glow: true, hang: true }, 12);
    b.cyl(0.006, 0.006, 0.8, x, y, b.H - 0.8, { color: '#111', hang: true }, 4);
    b.lamp(x, y, b.H - 1.0, '#ffe2b8', 0.6, 2.0);
  }
  tableLamp(b, 'shades', { shade: '#b08a3a', frame: '#6a5020' });
  return { b, mood: { bg: '#100c08', fog: [10, 24], hemi: 0.26, light: '#ffe2b8', power: 2.4 } };
};

// -----------------------------------------------------------------------------------------------
// The sports hall: court lines, bleachers, a second table behind the boards.

const sportshall: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const second = 2 * t.hx + 4.8;
  const X = Math.max(10.5, 3 * t.hx + 6.5);
  const Y = Math.max(8, t.hy + 7.3);
  const b = new RoomBuilder(X, Y, 7.5, t, rng, o.detail);
  // A community hall, not a tour room: its boards are the hall's own blue.
  const accent = '#3a6ad0';
  b.ambient.setRGB(0.32, 0.34, 0.37);
  b.sky = 0.15;
  b.shadow = 0.55;
  b.focus = 0.35;
  b.reach = 7;
  b.crowd = { mute: 0.25, phones: 0 };
  b.flat(2 * X, 2 * Y, 0, 0, 0.002, { mat: b.texMat(b.tex(1024, 768, art.court(rng))) });
  const low = b.texMat(b.tile(b.tex(128, 128, art.fleck('#26406e', rng, 1500, 4)), 1.6, 0.8));
  const high = b.texMat(b.tile(b.tex(128, 128, art.fleck('#aeaba3', rng, 1500, 4)), 1.6, 0.8));
  shell(b, { low, high, dado: 2.2, ceiling: '#8a8c92' });
  // Trusses and lights.
  for (let x = -X + 2; x < X; x += 3.5) {
    b.box(0.14, 2 * Y, 0.14, x, 0, b.H - 1.3, { color: '#5a5c62', hang: true });
    b.box(0.14, 2 * Y, 0.14, x, 0, b.H - 0.2, { color: '#5a5c62', hang: true });
    for (let y = -Y + 1; y < Y; y += 2)
      b.box(0.06, 0.06, 1.0, x, y, b.H - 1.16, { color: '#5a5c62', hang: true });
    for (let y = -Y + 3; y < Y - 1; y += 4) {
      b.box(0.7, 0.35, 0.1, x, y, b.H - 1.45, { color: '#3a3a3a', hang: true });
      b.flat(0.6, 0.28, x, y, b.H - 1.452, { color: '#f4f8ff', glow: true, hang: true }, true);
      b.lamp(x, y, b.H - 1.6, '#eef3ff', 0.55, 4.5);
    }
  }
  const high2 = b.texMat(b.tex(256, 64, art.nightWindow(8, 1, '#0d1a33', '#1b2c4a')));
  for (const side of ['N', 'S'] as const)
    b.onWall(side, (len) =>
      b.panel(len - 2, 1.0, 0, 0.01, 6.0, HALF, { mat: high2, glow: true, color: '#a0a8b8' }),
    );
  for (const side of ['E', 'W'] as const)
    b.onWall(side, () => {
      b.box(0.15, 1.3, 0.15, 0, 0.65, 3.4, { color: '#444' });
      b.panel(1.8, 1.05, 0, 1.31, 3.5, HALF, { color: '#f4f4f4' });
      b.box(0.45, 0.45, 0.02, 0, 1.55, 3.05, { color: '#e06010' });
      // Wall mats, close to the wall's own blue: nothing loud behind the far rail.
      b.panel(3.2, 1.2, 0, 0.02, 1.2, HALF, { color: '#22395f' });
    });
  // Wall bars.
  b.onWall('N', (len) => {
    for (let i = 0; i < 6; i++)
      b.box(0.08, 0.08, 2.6, -len / 2 + 1.5 + i * 0.9, 0.08, 0, { color: '#b08a5a' });
    for (let z = 0.2; z < 2.6; z += 0.15) b.rod(0.015, 4.6, -len / 2 + 3.75, 0.1, z, { color: '#c8a070' });
  });
  const name = o.name ?? 'Riverside Hall';
  stand(b, 'N', {
    dist: t.hy + 3.2,
    len: Math.min(2 * X - 6, 14),
    rows: 5,
    rise: 0.32,
    depth: 0.7,
    base: 0.2,
    seat: '#3a5aa0',
    step: '#6a6a70',
    fill: 0.35,
  });
  chairs(b, 'S', { dist: t.hy + 2.9, len: 2 * t.hx + 3, rows: 3, color: '#2a3a6a', fill: 0.35 });
  // Boards round the playing area, and another match on the next table.
  // Low boards round the playing area, the name repeated along them at its own size. The ends,
  // seen over the far rail from the aim view, keep their middle plain.
  const label = `${name.toUpperCase()}  ·  ${(o.event ?? 'Open').toUpperCase()}`;
  const bh = 0.55;
  const endLen = 2 * t.hy + 4.6;
  const sideLen = 2 * t.hx + 4.8;
  const ends = b.texMat(b.texFor(endLen, bh, 64, art.board(label, accent, 0.5)));
  const sides = b.texMat(b.texFor(sideLen, bh, 64, art.board(label, accent)));
  for (const s of [-1, 1]) {
    b.panel(endLen, bh, s * (t.hx + 2.4), 0, bh / 2, s < 0 ? 0 : PI, { mat: ends });
    b.panel(endLen, bh, s * (t.hx + 2.4), 0, bh / 2, s < 0 ? PI : 0, { mat: ends });
    b.panel(sideLen, bh, 0, s * (t.hy + 2.3), bh / 2, s < 0 ? HALF : -HALF, { mat: sides });
    b.panel(sideLen, bh, 0, s * (t.hy + 2.3), bh / 2, s < 0 ? -HALF : HALF, { mat: sides });
    otherTable(b, s * second, 0, { cloth: '#1d6b3a', wood: '#2a1a10', lamp: 'canopy' });
    if (o.detail > 0.6) {
      standing(b, s * (second - t.hx - 0.5), 0.6, s < 0 ? 0 : PI);
      chairs(b, s < 0 ? 'W' : 'E', {
        dist: second + t.hx + 1.4,
        len: 4,
        rows: 2,
        color: '#2a3a6a',
        fill: 0.4,
      });
    }
  }
  tableLamp(b, 'canopy', { frame: '#1a1a1a' });
  return { b, mood: { bg: '#15181e', fog: [16, 40], hemi: 0.3, light: '#f2f6ff', power: 2.8 } };
};

// -----------------------------------------------------------------------------------------------
// The tour hall: where the Challenge Tour and Q-School play, several matches at once. A dark hall
// with the tables in a row, each in its own bay behind low barriers, a pool of light over each and
// a black backdrop at each end; a few rows of seats along the outer walls.

const tourhall: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const accent = accentFor('tourhall', o.event) ?? BRAND.teal;
  const bayY = t.hy + 2.2;
  const pitch = 2 * bayY;
  const bays = o.detail > 0.6 ? 2 : 1;
  const endX = t.hx + 3.0;
  const outer = bays * pitch + bayY;
  const rows = 3;
  const X = endX + 3.0;
  const Y = outer + 0.6 + rows * 0.8 + 1.2;
  const b = new RoomBuilder(X, Y, 7, t, rng, o.detail);
  b.ambient.setRGB(0.11, 0.115, 0.13);
  b.sky = 0.1;
  b.shadow = 0.8;
  b.focus = 0.35;
  b.reach = 9;
  b.crowd = { mute: 0.3, phones: 0.01 };
  const carpet = b.texMat(b.tile(b.tex(128, 128, art.fleck('#262a32', rng, 2000, 2)), 1));
  const walls = b.texMat(b.tile(b.tex(128, 128, art.fleck('#2c3038', rng, 1200)), 1.5));
  shell(b, { floor: carpet, high: walls, trim: '#101116', ceiling: '#08090b' });
  const title = o.event ?? o.name ?? 'Challenge Tour';
  const label = `${WORDMARK}  ·  ${title.toUpperCase()}`;
  const floor = b.texMat(
    b.texFor(2 * endX, 2 * bayY - 0.2, 512, art.stageFloor(accent, 2 * endX, rng, '#3a3f4a')),
  );
  // Snooker tables next to a snooker table, pool next to pool.
  const cloth = t.hx > 1.6 ? '#1d6b3a' : '#1f5a9a';
  for (let k = -bays; k <= bays; k++) {
    const y = k * pitch;
    const no = k + bays + 1;
    b.flat(2 * endX, 2 * bayY - 0.2, 0, y, 0.005, { mat: floor });
    // The backdrops at both ends, on feet, with the table's number.
    const bw = 2 * bayY - 0.4;
    const bdh = 2.2;
    const drape = b.texMat(b.texFor(bw, bdh, 256, art.backdrop(accent, 'Challenge Tour', `Table ${no}`)));
    for (const s of [-1, 1]) {
      const x = s * endX;
      b.box(0.06, bw, bdh, x + s * 0.04, y, 0, { color: '#0c0d10' });
      b.panel(bw, bdh, x, y, bdh / 2, s < 0 ? 0 : PI, { mat: drape });
      for (const e of [-1, 1])
        b.box(0.5, 0.06, 0.03, x + s * 0.04, y + (e * bw) / 2, 0, { color: '#2a2c32' });
    }
    // The table's own score screen on a post by the corner.
    b.push(endX - 0.7, y + bayY - 0.6, -PI * 0.75);
    b.cyl(0.03, 0.03, 1.5, 0, 0, 0, { color: '#2a2c32' }, 6);
    b.box(0.4, 0.3, 0.03, 0, 0, 0, { color: '#2a2c32' });
    b.panel(0.9, 0.5, 0, 0.03, 1.75, HALF, {
      mat: b.texMat(b.tex(256, 144, art.scoreboard(`Table ${no}`, rng, accent))),
      glow: true,
    });
    b.box(0.94, 0.04, 0.54, 0, 0, 1.48, { color: '#111' });
    b.pop();
    if (k === 0) continue;
    otherTable(b, 0, y, { cloth, wood: '#2a1a10', lamp: 'canopy' });
    // Their match: one at the table, one in the chair.
    if (o.detail > 0.6) {
      const side = rng.next() < 0.5 ? -1 : 1;
      standing(b, side * (t.hx + 0.5), y + rng.range(-0.6, 0.6), side < 0 ? 0 : PI);
      const cx = -side * t.hx * 0.55;
      const cy = y - (t.hy + 1.15);
      b.box(0.44, 0.44, 0.45, cx, cy, 0, { color: '#1a1b20' });
      b.box(0.44, 0.06, 0.5, cx, cy - 0.2, 0.45, { color: '#1a1b20' });
      seated(b, cx, cy, 0.45, HALF);
    }
  }
  // Low barriers between the bays and along the outside: the tour's name along both faces.
  const bl = 2 * endX;
  const bh = 0.75;
  const barrier = b.texMat(b.texFor(bl, bh, 64, art.board(label, accent)));
  for (let k = -bays; k <= bays + 1; k++) {
    const y = (k - 0.5) * pitch;
    b.box(bl, 0.06, bh, 0, y, 0, { color: BRAND.navyDeep });
    for (const s of [-1, 1]) b.panel(bl, bh, 0, y + s * 0.031, bh / 2, s * HALF, { mat: barrier });
    b.box(bl, 0.08, 0.03, 0, y, bh, { color: accent, glow: true });
  }
  // A few rows of seats along each long wall, looking over all the tables.
  for (const side of ['N', 'S'] as const)
    stand(b, side, {
      dist: outer + 0.6,
      len: 2 * endX,
      rows,
      rise: 0.35,
      depth: 0.8,
      base: 0.25,
      seat: '#1a2236',
      step: '#121318',
      fill: 0.35,
    });
  // Trusses across the hall with the lights for each row of tables, and a banner at each end.
  for (const s of [-1, 1]) {
    const x = s * (t.hx + 1.2);
    b.box(0.3, 2 * Y, 0.3, x, 0, 5.2, { color: '#2a2c32', hang: true });
    for (let k = -bays; k <= bays; k++)
      b.flat(0.3, 0.3, x, k * pitch, 5.198, { color: '#eef2ff', glow: true, hang: true }, true);
  }
  b.onWall('E', (len) =>
    b.panel(Math.min(len - 2, 12), 0.9, 0, 0.02, 4.4, HALF, {
      mat: b.texMat(b.texFor(Math.min(len - 2, 12), 0.9, 64, art.board(label, accent, 0.3))),
    }),
  );
  b.onWall('W', (len) =>
    b.panel(Math.min(len - 2, 12), 0.9, 0, 0.02, 4.4, HALF, {
      mat: b.texMat(b.texFor(Math.min(len - 2, 12), 0.9, 64, art.board(label, accent, 0.3))),
    }),
  );
  for (const [x, y] of [
    [X - 1.5, Y - 1.5],
    [-X + 1.5, Y - 1.5],
    [X - 1.5, -Y + 1.5],
    [-X + 1.5, -Y + 1.5],
  ] as const)
    b.lamp(x, y, 3, '#cfd8ff', 0.35, 4);
  tableLamp(b, 'canopy', { frame: '#111' });
  return { b, mood: { bg: '#07080c', fog: [14, 36], hemi: 0.1, light: '#f4f6ff', power: 3.0 } };
};

// -----------------------------------------------------------------------------------------------
// The grand billiard hall: columns, chandeliers, tall windows.

const neva: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const X = Math.max(7, t.hx + 5.2);
  const Y = Math.max(6, t.hy + 4.9);
  const b = new RoomBuilder(X, Y, 5.4, t, rng, o.detail);
  b.ambient.setRGB(0.12, 0.1, 0.075);
  b.focus = 0.3;
  b.reach = 6;
  const floor = b.texMat(b.tile(b.tex(256, 256, art.planks('#7a4e28', rng, 8, true)), 1.4));
  const low = b.texMat(b.tile(b.tex(128, 128, art.fleck('#1c3a2c', rng, 1500)), 1));
  const high = b.texMat(b.tile(b.tex(128, 128, art.wallpaper('#21463a', '#2b5646', true)), 0.9));
  shell(b, { floor, low, high, dado: 1.0, trim: '#d9cfb3', ceiling: '#e0d6bc' });
  const cream = '#d9cfb3';
  const gold = '#b8913e';
  const glass = b.texMat(b.tex(128, 256, art.nightWindow(2, 4, '#0b1630', '#24304a')));
  for (const side of ['N', 'S', 'E', 'W'] as const)
    b.onWall(side, (len) => {
      b.box(len, 0.25, 0.35, 0, 0.12, b.H - 0.35, { color: cream });
      b.box(len, 0.05, 0.06, 0, 0.27, b.H - 0.38, { color: gold });
      const bays = Math.max(2, Math.round(len / 2.6));
      for (let i = 0; i <= bays; i++) {
        const u = -len / 2 + (i * len) / bays;
        b.box(0.42, 0.14, b.H - 0.35, u, 0.07, 0, { color: cream });
        b.box(0.5, 0.18, 0.2, u, 0.09, b.H - 0.7, { color: gold });
      }
      for (let i = 0; i < bays; i++) {
        const u = -len / 2 + ((i + 0.5) * len) / bays;
        if (side === 'S')
          windowPane(b, u, 2.4, 1.3, 2.6, glass, cream, {
            arch: true,
            curtains: '#6e1018',
            brightness: '#a0a8c0',
          });
        else if (side === 'N') {
          picture(b, u, 2.5, 1.2, 2.2, b.texMat(b.tex(64, 128, art.fleck('#5a6670', rng, 200))), gold, true);
          b.box(1.6, 0.6, 0.42, u, 0.4, 0, { color: '#3a1a10' });
          b.box(1.6, 0.16, 0.5, u, 0.1, 0.42, { color: '#3a1a10' });
          if (rng.next() < 0.5 * o.detail) seated(b, u, 0.42, 0.42, HALF, true);
        } else if (i === Math.floor(bays / 2)) {
          picture(b, u, 2.7, 1.3, 1.8, b.texMat(b.tex(128, 180, art.portrait(rng))), gold);
        } else picture(b, u, 2.5, 0.9, 0.7, b.texMat(b.tex(128, 96, art.portrait(rng))), gold);
        if (side !== 'S') b.lamp(u, 1.0, 2.6, '#ffe2b0', 0.25, 1.4);
      }
    });
  // Freestanding columns towards the corners.
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const x = sx * (t.hx + 3.3);
      const y = sy * (t.hy + 3.0);
      b.box(0.8, 0.8, 0.4, x, y, 0, { color: cream });
      b.cyl(0.3, 0.32, b.H - 1.0, x, y, 0.4, { color: '#e8dfc8' }, 16);
      b.box(0.8, 0.8, 0.3, x, y, b.H - 0.6, { color: gold });
    }
  for (const sx of [-1, 1]) chandelier(b, sx * (t.hx + 2.0), 0, b.H - 1.9, 1.1, 1.3);
  if (o.detail > 0.6)
    for (const s of [-1, 1])
      chairs(b, s < 0 ? 'S' : 'N', {
        dist: t.hy + 2.6,
        len: 2 * t.hx,
        rows: 1,
        color: '#6e1018',
        fill: 0.6,
        formal: true,
      });
  tableLamp(b, 'canopy', { frame: '#2a1a0a', warm: '#fff0d6' });
  return { b, mood: { bg: '#0d0a06', fog: [12, 30], hemi: 0.22, light: '#fff0d6', power: 2.6 } };
};

// -----------------------------------------------------------------------------------------------
// The manor house: an invitational in the library.

const manor: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const X = Math.max(6.4, t.hx + 4.4);
  const Y = Math.max(5.6, t.hy + 4.9);
  const b = new RoomBuilder(X, Y, 3.9, t, rng, o.detail);
  b.ambient.setRGB(0.09, 0.07, 0.05);
  b.focus = 0.3;
  b.reach = 6;
  const floor = b.texMat(b.tile(b.tex(256, 256, art.planks('#3b2414', rng, 6)), 1.4));
  const oak = b.texMat(b.tile(b.tex(256, 256, art.panelling('#3f2614', 2)), 1.2, 2.3));
  const paper = b.texMat(b.tile(b.tex(128, 128, art.wallpaper('#3a1d1d', '#4a2626', true)), 0.7));
  shell(b, { floor, low: oak, high: paper, dado: 2.3, trim: '#24140a', ceiling: '#d8cdb4' });
  for (const side of ['N', 'S', 'E', 'W'] as const)
    b.onWall(side, (len) => b.box(len, 0.2, 0.25, 0, 0.1, b.H - 0.25, { color: '#e0d4b8' }));
  // The rug.
  const rug = b.texMat(
    b.tile(
      b.tex(
        256,
        256,
        art.carpet('#5a1618', mix('#c49a4a', '#5a1618', 0.4), mix('#1d2b4a', '#5a1618', 0.3), rng, 1),
      ),
      1.1,
    ),
  );
  b.flat(2 * t.hx + 3.2, 2 * t.hy + 3.0, 0, 0, 0.006, { mat: rug });
  b.flat(2 * t.hx + 3.4, 2 * t.hy + 3.2, 0, 0, 0.005, { color: '#2a1a3a' });
  const gold = '#b8913e';
  b.onWall('N', (len) => {
    const w = len - 1.6;
    b.box(w, 0.4, 3.0, 0, 0.2, 0, { color: '#2e1a0c' });
    b.panel(w - 0.2, 2.7, 0, 0.405, 1.55, HALF, {
      mat: b.texMat(b.tile(b.tex(512, 512, art.books(rng)), 2.0, 2.7)),
    });
    b.box(w + 0.1, 0.45, 0.12, 0, 0.22, 3.0, { color: '#2e1a0c' });
    for (let i = 0; i < 3; i++) b.lamp(-w / 3 + (i * w) / 3, 1.0, 2.6, '#ffd9a0', 0.25, 1.5);
  });
  b.onWall('E', (len) => {
    b.box(2.2, 0.5, b.H, 0, 0.25, 0, { color: '#5a4a3a' });
    b.box(1.9, 0.22, 1.3, 0, 0.6, 0, { color: '#a89a84' });
    b.panel(0.9, 0.8, 0, 0.715, 0.45, HALF, { color: '#080605' });
    b.panel(0.7, 0.4, 0, 0.72, 0.22, HALF, { mat: b.texMat(b.tex(128, 80, art.fire(rng))), glow: true });
    b.box(2.1, 0.34, 0.1, 0, 0.62, 1.3, { color: '#a89a84' });
    picture(b, 0, 2.35, 0.95, 1.2, b.texMat(b.tex(128, 170, art.portrait(rng))), gold);
    for (const s of [-1, 1]) {
      b.cyl(0.03, 0.04, 0.3, s * 0.8, 0.62, 1.4, { color: gold }, 8);
      b.ball(0.03, s * 0.8, 0.62, 1.73, { color: '#ffd890', glow: true }, 6);
    }
    b.lamp(0, 1.2, 0.4, '#ff7a20', 0.9, 1.8);
    picture(b, -len * 0.33, 1.7, 0.7, 0.9, b.texMat(b.tex(128, 170, art.portrait(rng))), gold);
    picture(b, len * 0.33, 1.7, 0.7, 0.9, b.texMat(b.tex(128, 170, art.portrait(rng))), gold);
  });
  b.onWall('W', (len) => {
    for (const s of [-1, 1])
      picture(b, s * len * 0.25, 2.0, 1.0, 1.3, b.texMat(b.tex(128, 170, art.portrait(rng))), gold);
    // A long-case clock.
    b.box(0.5, 0.35, 2.1, 0, 0.18, 0, { color: '#2a160a' });
    b.disc(0.17, 0, 0.36, 1.8, HALF, { color: '#efe6d0' }, 20);
    for (const s of [-1, 1]) sconce(b, s * len * 0.42, 2.0, '#ffd9a0', 0.3);
  });
  b.onWall('S', (len) => {
    const glass = b.texMat(b.tex(128, 256, art.nightWindow(2, 4, '#0b1830', '#15233a')));
    const n = Math.max(2, Math.floor(len / 3.2));
    for (let i = 0; i < n; i++)
      windowPane(b, -len / 2 + ((i + 0.5) * len) / n, 1.9, 1.2, 2.3, glass, '#e0d4b8', {
        curtains: '#24361f',
        brightness: '#8890a0',
      });
  });
  // Chesterfields at the ends, lamps beside them, and the guests.
  for (const s of [-1, 1]) {
    const x = s * (t.hx + 2.7);
    const rot = s < 0 ? 0 : PI;
    b.push(x, 0, rot);
    b.box(0.9, 2.0, 0.42, 0, 0, 0, { color: '#4a1410' });
    b.box(0.22, 2.0, 0.42, -0.34, 0, 0.42, { color: '#4a1410' });
    for (const e of [-1, 1]) b.box(0.9, 0.2, 0.25, 0, e * 0.9, 0.42, { color: '#4a1410' });
    b.box(0.5, 0.5, 0.6, 0, 1.4, 0, { color: '#2a160a' });
    b.cyl(0.03, 0.08, 0.35, 0, 1.4, 0.6, { color: gold }, 8);
    b.cyl(0.1, 0.18, 0.22, 0, 1.4, 0.95, { color: '#f3dca8', glow: true }, 12);
    b.lamp(0, 1.4, 1.1, '#ffd9a0', 0.4, 1.4);
    for (let k = 0; k < 2; k++)
      if (rng.next() < 0.7 * o.detail) seated(b, -0.05, -0.45 + k * 0.9, 0.42, 0, true);
    b.pop();
  }
  chairs(b, 'N', { dist: t.hy + 2.5, len: 2 * t.hx + 1, rows: 2, color: '#c9a050', fill: 0.8, formal: true });
  for (const s of [-1, 1]) chandelier(b, s * (t.hx + 1.7), -0.6, b.H - 1.25, 0.8, 0.9);
  tableLamp(b, 'canopy', { frame: '#2e1a0c', warm: '#ffeccc' });
  return { b, mood: { bg: '#0b0704', fog: [10, 24], hemi: 0.18, light: '#ffe7c2', power: 2.5 } };
};

// -----------------------------------------------------------------------------------------------
// The exhibition centre: black drapes, two stands, the tour's backdrop.

const exhibition: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const rows = 6;
  const depth = 0.8;
  const X = Math.max(9, t.hx + 7.5);
  const Y = Math.max(8.5, t.hy + 3.0 + rows * depth + 0.9);
  const b = new RoomBuilder(X, Y, 8, t, rng, o.detail);
  const accent = accentFor('exhibition', o.event) ?? BRAND.blue;
  b.ambient.setRGB(0.05, 0.05, 0.06);
  b.shadow = 0.8;
  b.focus = 0.35;
  b.reach = 8;
  b.crowd = { mute: 0.45, phones: 0.02 };
  const concrete = b.texMat(b.tile(b.tex(128, 128, art.fleck('#2a2a2c', rng, 2500)), 2));
  const drapes = b.texMat(b.tile(b.tex(128, 64, art.drape('#141418')), 1.2, b.H));
  shell(b, { floor: concrete, high: drapes, ceiling: '#08080a' });
  b.flat(2 * t.hx + 4.6, 2 * t.hy + 4.0, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(2 * t.hx + 4.6, 2 * t.hy + 4.0, 768, art.stageFloor(accent, 2 * t.hx + 4.6, rng))),
  });
  for (let x = -X + 1.5; x < X; x += 3)
    b.box(0.3, 2 * Y, 0.3, x, 0, b.H - 0.6, { color: '#202024', hang: true });
  const title = o.event ?? o.name ?? 'Exhibition Centre';
  for (const side of ['N', 'S'] as const)
    stand(b, side, {
      dist: t.hy + 3.0,
      len: 2 * t.hx + 5,
      rows,
      rise: 0.36,
      depth,
      base: 0.3,
      seat: '#1a2438',
      step: '#121318',
      fill: 0.7,
      fascia: {
        h: 0.7,
        make: (len, h) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent))),
        edge: accent,
      },
    });
  b.onWall('E', () => {
    b.box(7, 1.2, 0.5, 0, 0.6, 0, { color: '#111' });
    b.panel(6.4, 3.0, 0, 0.05, 3.4, HALF, {
      mat: b.texMat(b.tex(640, 300, art.screen(title, o.event ? (o.name ?? '') : 'Live', accent))),
      glow: true,
    });
    b.lamp(0, 2.5, 2.4, accent, 0.5, 3.5);
  });
  b.onWall('W', () => {
    for (const s of [-1, 1]) b.box(0.15, 0.15, 3.6, s * 1.7, 1.2, 0, { color: '#2a2a2e' });
    b.panel(3.2, 1.8, 0, 1.3, 3.0, HALF, {
      mat: b.texMat(b.tex(512, 288, art.scoreboard(title, rng, accent))),
      glow: true,
    });
    b.lamp(0, 3, 3, '#6aa0ff', 0.4, 3);
  });
  // Boards round the arena floor.
  const led = b.texMat(b.texFor(2 * t.hy + 3.6, 0.55, 64, art.ledBoard(rng, accent)));
  for (const s of [-1, 1]) {
    b.panel(2 * t.hy + 3.6, 0.55, s * (t.hx + 2.5), 0, 0.28, s < 0 ? 0 : PI, {
      mat: led,
      glow: true,
      color: '#c8c8c8',
    });
  }
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    b.lamp(sx * (X - 1), sy * (Y - 1), 0.5, accent, 0.6, 3);
  cornerTowers(b, {
    x: t.hx + 3.4,
    y: t.hy + 2.4,
    h: 2.6,
    accent,
    size: 1.0,
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
  });
  tableLamp(b, 'rig');
  return { b, mood: { bg: '#05070d', fog: [14, 34], hemi: 0.08, light: '#ffffff', power: 3.2 } };
};

// -----------------------------------------------------------------------------------------------
// The theatre: steep seats close round three sides, the players' entrance on the fourth.

const theatre: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const rows = 8;
  const depth = 0.8;
  const rise = 0.42;
  const dy = t.hy + 2.6;
  const dx = t.hx + 2.9;
  const X = dx + rows * depth + 0.6;
  const Y = dy + rows * depth + 0.6;
  const b = new RoomBuilder(X, Y, 9, t, rng, o.detail);
  const accent = accentFor('theatre', o.event) ?? BRAND.purple;
  b.ambient.setRGB(0.035, 0.035, 0.045);
  b.shadow = 0.85;
  b.focus = 0.4;
  b.reach = 8;
  b.crowd = { mute: 0.5, phones: 0.025 };
  const rimZ = 0.9 + rows * rise;
  const wall = b.texMat(b.tex(16, 512, art.haze(accent, Math.min(0.92, (rimZ + 2.0) / b.H), '#06060a')));
  shell(b, { floor: '#0a0a0c', high: wall, ceiling: '#050506' });
  b.flat(2 * dx, 2 * dy, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(2 * dx, 2 * dy, 768, art.stageFloor(accent, 2 * dx, rng))),
  });
  // A thin line of light where the top rows meet the walls.
  for (const side of ['N', 'S', 'W'] as const)
    b.onWall(side, (len) => b.box(len, 0.04, 0.03, 0, 0.04, rimZ + 1.3, { color: accent, glow: true }));
  const seat = '#2a2140';
  const wood = '#2e1a0e';
  const top = stand(b, 'N', {
    dist: dy,
    len: 2 * dx,
    rows,
    rise,
    depth,
    base: 0.9,
    seat,
    step: '#141416',
    fill: 0.92,
    fascia: { h: 1.0, color: wood, edge: accent },
  });
  stand(b, 'S', {
    dist: dy,
    len: 2 * dx,
    rows,
    rise,
    depth,
    base: 0.9,
    seat,
    step: '#141416',
    fill: 0.92,
    fascia: { h: 1.0, color: wood, edge: accent },
  });
  stand(b, 'W', {
    dist: dx,
    len: 2 * dy,
    rows,
    rise,
    depth,
    base: 0.9,
    seat,
    step: '#141416',
    fill: 0.92,
    fascia: { h: 1.0, color: wood, edge: accent },
  });
  // Fill the corners.
  for (const sy of [-1, 1])
    b.box(X - dx + 0.2, Y - dy, top + 1, -(dx + X) / 2, (sy * (dy + Y)) / 2, 0, { color: '#0c0c0e' });
  // The east end: curtains, the way in and the scoreboard above.
  const title = o.event ?? o.name ?? 'The Forge Theatre';
  b.onWall('E', (len) => {
    b.panel(len, 6, 0, 0.3, 3, HALF, {
      mat: b.texMat(b.tile(b.tex(128, 64, art.drape(mix('#2a3156', accent, 0.25))), 1.0, 6)),
    });
    b.box(2.6, 0.4, 2.6, 0, 0.3, 0, { color: '#050505' });
    b.panel(2.4, 2.4, 0, 0.51, 1.2, HALF, { color: '#020202' });
    b.box(2.9, 0.42, 0.16, 0, 0.3, 2.6, { color: wood });
    b.panel(4.2, 1.6, 0, 0.6, 4.4, HALF, {
      mat: b.texMat(b.tex(512, 200, art.scoreboard(title, rng, accent))),
      glow: true,
    });
    b.box(4.4, 0.2, 1.8, 0, 0.45, 3.5, { color: '#111' });
    b.lamp(0, 2, 4, accent, 0.3, 3);
    // A soft wash of the accent on the curtain: a calm, coloured backdrop over the far rail.
    for (const s of [-1, 1]) b.lamp(s * len * 0.3, 1.6, 0.4, accent, 0.9, 3.2);
  });
  cornerTowers(b, {
    x: dx + 0.9,
    y: dy + 0.9,
    h: 2.6,
    accent,
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
    only: [
      [1, -1],
      [1, 1],
    ],
  });
  for (const [x, y] of [
    [0, Y - 1],
    [0, -Y + 1],
    [-X + 1, 0],
  ] as const)
    b.lamp(x, y, top + 2, '#ffe8c8', 0.35, 3.5);
  tableLamp(b, 'rig');
  return { b, mood: { bg: '#05050b', fog: [12, 28], hemi: 0.06, light: '#ffffff', power: 3.3 } };
};

// -----------------------------------------------------------------------------------------------
// The palace: a Victorian great hall under a glass and iron vault.

const palace: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const rows = 10;
  const depth = 0.85;
  const dy = t.hy + 3.0;
  const dx = t.hx + 3.4;
  const X = dx + 9 * depth + 3.2;
  const Y = dy + rows * depth + 0.8;
  const spring = 9;
  const b = new RoomBuilder(X, Y, spring + Y, t, rng, o.detail);
  const accent = accentFor('palace', o.event) ?? BRAND.purple;
  b.ambient.setRGB(0.045, 0.04, 0.06);
  b.shadow = 0.85;
  b.focus = 0.3;
  b.reach = 10;
  b.crowd = { mute: 0.45, phones: 0.02 };
  const bricks = b.texMat(b.tile(b.tex(256, 256, art.brick('#5e3a2a', '#3a2a22', rng)), 1.0, 0.6));
  b.flat(2 * X, 2 * Y, 0, 0, 0.002, {
    mat: b.texMat(b.tile(b.tex(256, 256, art.planks('#2a1c12', rng, 8)), 1.4)),
  });
  b.flat(2 * dx, 2 * dy, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(2 * dx, 2 * dy, 768, art.stageFloor(accent, 2 * dx, rng))),
  });
  for (const side of ['N', 'S'] as const)
    b.onWall(side, (len) => {
      b.panel(len, spring, 0, 0, spring / 2, HALF, { mat: bricks });
      for (let u = -len / 2 + 3; u < len / 2 - 2; u += 4) {
        b.panel(1.6, 3.4, u, 0.02, spring - 2.6, HALF, { color: '#2a1850', glow: true });
        b.arch(0.8, u, 0.02, spring - 0.9, HALF, { color: '#2a1850', glow: true });
      }
    });
  for (const side of ['E', 'W'] as const)
    b.onWall(side, (len) => {
      b.panel(len, spring, 0, 0, spring / 2, HALF, { mat: bricks });
      b.arch(len / 2, 0, 0, spring, HALF, { mat: bricks });
    });
  b.onWall('E', () =>
    b.disc(
      3.4,
      0,
      0.05,
      spring + 3.0,
      HALF,
      { mat: b.texMat(b.tex(512, 512, art.rose(rng))), glow: true, color: '#d8d0e8' },
      40,
    ),
  );
  vault(b, spring, 16, { iron: '#3a3a48', glass: '#141a38', ribs: '#2a2a32', ribEvery: 4 });
  // Up-lights washing the brick in colour.
  for (const side of [-1, 1])
    for (let x = -X + 3; x < X; x += 4)
      b.lamp(x, side * (Y - 0.6), 1.5, side < 0 ? '#5a3ae0' : '#3a5ae0', 0.7, 4.5);
  for (const side of [-1, 1]) b.lamp(side * (X - 0.6), 0, 2, accent, 1.0, 6);
  const fascia = {
    h: 0.8,
    make: (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent))),
    edge: accent,
  };
  for (const side of ['N', 'S'] as const)
    stand(b, side, {
      dist: dy,
      len: 2 * dx,
      rows,
      rise: 0.42,
      depth,
      base: 0.6,
      seat: '#2a1a5a',
      step: '#141418',
      fill: 0.85,
      fascia,
    });
  stand(b, 'W', {
    dist: dx,
    len: 2 * dy,
    rows: 9,
    fascia: {
      ...fascia,
      make: (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent, 0.4))),
    },
    rise: 0.42,
    depth,
    base: 0.6,
    seat: '#2a1a5a',
    step: '#141418',
    fill: 0.85,
  });
  for (const sy of [-1, 1])
    b.box(X - dx, Y - dy, 0.6 + rows * 0.42 + 1, -(dx + X) / 2, (sy * (dy + Y)) / 2, 0, { color: '#0c0c10' });
  // The east end: a stage with the screen and the walk-on arch.
  const title = o.event ?? o.name ?? 'Kingsmere Palace';
  b.onWall('E', (len) => {
    b.box(Math.min(len - 2, 14), 2.6, 0.9, 0, 1.3, 0, { color: '#101014' });
    b.panel(8, 4, 0, 0.3, 5.0, HALF, {
      mat: b.texMat(b.tex(800, 400, art.screen(title, o.event ? (o.name ?? '') : 'Live', accent))),
      glow: true,
    });
    // The walk-on arch: dark posts (no bright lines behind the table in the aim view), the light
    // only along the lintel and from the floor.
    for (const s of [-1, 1]) {
      b.box(0.14, 0.14, 3.2, s * 1.6, 2.4, 0.9, { color: '#1c1a28' });
      b.lamp(s * 1.6, 2.8, 1.2, accent, 0.5, 2.0);
    }
    b.box(3.34, 0.14, 0.14, 0, 2.4, 4.1, { color: '#1c1a28' });
    b.box(3.0, 0.02, 0.04, 0, 2.32, 4.15, { color: accent, glow: true });
  });
  cornerTowers(b, {
    x: dx + 0.9,
    y: dy + 0.9,
    h: 2.6,
    accent,
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
    only: [
      [1, -1],
      [1, 1],
    ],
  });
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) chandelier(b, sx * (dx + 1.5), sy * (dy - 1), 10, 2.2, 1.2);
  tableLamp(b, 'rig');
  return { b, mood: { bg: '#06050d', fog: [18, 56], hemi: 0.08, light: '#ffffff', power: 3.3 } };
};

// -----------------------------------------------------------------------------------------------
// The arena: a full bowl, the screens, the walk-on.

const arena: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const rows = 12;
  const depth = 0.85;
  const rise = 0.45;
  const base = 0.7;
  const dy = t.hy + 3.2;
  const dx = t.hx + 3.6;
  const X = dx + rows * depth + 0.8;
  const Y = dy + rows * depth + 0.8;
  const b = new RoomBuilder(X, Y, 18, t, rng, o.detail);
  const accent = accentFor('arena', o.event) ?? BRAND.purple;
  b.ambient.setRGB(0.04, 0.04, 0.05);
  b.shadow = 0.85;
  b.focus = 0.45;
  b.reach = 10;
  b.crowd = { mute: 0.55, phones: 0.03 };
  const topZ = base + rows * rise;
  // Black walls with a haze of the accent where the bowl meets them.
  // Above the stands' back walls (1.2 m over the top row), where it can be seen.
  const wall = b.texMat(b.tex(16, 512, art.haze(accent, (topZ + 2.4) / b.H)));
  shell(b, { floor: '#0b0b0e', high: wall, ceiling: '#040405' });
  b.flat(2 * dx, 2 * dy, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(2 * dx, 2 * dy, 768, art.stageFloor(accent, 2 * dx, rng))),
  });
  const title = o.event ?? o.name ?? 'Northgate Arena';
  const board = (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent)));
  // The ends of the bowl, seen over the far rail from the aim view, keep the middle dark.
  const endBoard = (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent, 0.4)));
  const common = {
    rows,
    rise,
    depth,
    base,
    seat: '#1c2133',
    step: '#0d0f14',
    fill: 0.88,
    fascia: { h: 0.9, make: board, edge: accent },
  };
  // The walk-on comes through the north stand, off towards a corner, so neither end of the table
  // looks straight down a lit tunnel.
  const gap = 3.2;
  const gapAt = dx * 0.55;
  stand(b, 'N', { ...common, dist: dy, len: 2 * dx, gap, gapAt });
  stand(b, 'S', { ...common, dist: dy, len: 2 * dx });
  const ends = { ...common, fascia: { ...common.fascia, make: endBoard } };
  stand(b, 'W', { ...ends, dist: dx, len: 2 * dy });
  stand(b, 'E', { ...ends, dist: dx, len: 2 * dy });
  // A ribbon of light round the top of the bowl.
  for (const side of ['N', 'S', 'E', 'W'] as const)
    b.onWall(side, (len) =>
      b.panel(len, 0.8, 0, 0.02, topZ + 1.0, HALF, { mat: board(len, 0.8), glow: true, color: '#d0d0d0' }),
    );
  // The walk-on: a lit tunnel through the stand.
  b.facing('N', dy, () => {
    b.push(gapAt, 0);
    b.box(gap, rows * depth, 0.25, 0, (rows * depth) / 2, 2.8, { color: '#0a0a0c' });
    for (const s of [-1, 1])
      b.box(0.08, 0.08, 2.8, s * (gap / 2 - 0.05), 0.04, 0, { color: accent, glow: true });
    b.box(gap - 0.02, 0.08, 0.08, 0, 0.04, 2.8, { color: accent, glow: true });
    b.panel(gap - 0.2, 2.8, 0, rows * depth - 0.1, 1.4, -HALF, {
      color: mix(BRAND.night, accent, 0.25),
      glow: true,
    });
    b.lamp(0, 1, 1.5, accent, 0.7, 3);
    b.pop();
  });
  // Columns in the corners, with the event on them, for the shots behind the corner pockets.
  cornerTowers(b, {
    x: dx + 0.9,
    y: dy + 0.9,
    h: 2.6,
    accent,
    size: 1.2,
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
  });
  // The centre-hung screens.
  const hz = 11;
  b.box(5.2, 3.2, 2.6, 0, 0, hz, { color: '#0a0a0c', hang: true });
  const sb = b.texMat(b.tex(512, 288, art.scoreboard(title, rng, accent)));
  b.panel(4.8, 2.3, 0, 1.61, hz + 1.3, HALF, { mat: sb, glow: true, hang: true });
  b.panel(4.8, 2.3, 0, -1.61, hz + 1.3, -HALF, { mat: sb, glow: true, hang: true });
  b.panel(2.9, 2.3, 2.61, 0, hz + 1.3, 0, { mat: sb, glow: true, hang: true });
  b.panel(2.9, 2.3, -2.61, 0, hz + 1.3, PI, { mat: sb, glow: true, hang: true });
  b.box(5.3, 3.3, 0.06, 0, 0, hz - 0.03, { color: accent, glow: true, hang: true });
  b.cyl(0.05, 0.05, b.H - hz - 2.6, 0, 0, hz + 2.6, { color: '#222', hang: true }, 6);
  // Catwalks.
  for (let x = -X + 3; x < X; x += 5)
    b.box(0.6, 2 * Y, 0.3, x, 0, b.H - 2.5, { color: '#18181c', hang: true });
  // House lights, low.
  for (const [x, y] of [
    [0, Y - 3],
    [0, -Y + 3],
    [X - 3, 0],
    [-X + 3, 0],
  ] as const)
    b.lamp(x, y, topZ + 3, '#ffe8d0', 0.45, 5);
  for (const s of [-1, 1]) b.lamp(0, s * (dy + 0.5), 0.6, accent, 0.45, 2.5);
  tableLamp(b, 'rig');
  return { b, mood: { bg: '#04060d', fog: [20, 60], hemi: 0.06, light: '#ffffff', power: 3.4 } };
};

const MAKERS: Record<RoomId, Make> = {
  pub,
  club,
  social,
  cafe,
  sportshall,
  tourhall,
  neva,
  manor,
  exhibition,
  theatre,
  palace,
  arena,
};
