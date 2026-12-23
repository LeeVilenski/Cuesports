import { Vector3, type MeshBasicMaterial } from 'three';
import { Rng } from '@cuesports/shared';
import type { RoomId } from '../../game/rooms';
import * as art from './art';
import { accentFor, BRAND, display, mix, WORDMARK } from './brand';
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
  b.ambient.setRGB(0.27, 0.19, 0.13);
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
// The pool club: rows of tables under their lamps, painted blockwork, strip lights over the
// walkways.

const club: Make = (t, o) => {
  const rng = new Rng(o.seed);
  // Long enough for a table off each corner of yours as well as either side of it.
  const X = Math.max(5.6, t.hx + 3.6, 3 * t.hx + 3.2);
  const gap = 2 * t.hy + 2.9;
  const Y = gap + t.hy + 1.6;
  const b = new RoomBuilder(X, Y, 3.0, t, rng, o.detail);
  b.ambient.setRGB(0.13, 0.14, 0.155);
  b.sky = 0.1;
  b.focus = 0.2;
  b.reach = 6;
  const floor = b.texMat(b.tile(b.tex(128, 128, art.fleck('#2a3040', rng, 2500, 2)), 1));
  // Painted blockwork: dark green to the rail, a lighter green above.
  const low = b.texMat(b.tile(b.tex(256, 256, art.brick('#1d2a24', '#18221d', rng)), 1.8, 1.7));
  const high = b.texMat(b.tile(b.tex(256, 256, art.brick('#34423c', '#2c3832', rng)), 1.8, 1.7));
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
  // More tables off the corners (none straight down the table from yours).
  const far = 2 * t.hx + 2.0;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      otherTable(b, sx * far, sy * gap, {
        cloth: cloths[rng.int(4)]!,
        wood: '#1a1410',
        covered: rng.next() < 0.35,
        shade: '#1a1a1a',
      });
  // Strip lights over the walkways between the rows.
  for (const s of [-1, 1])
    for (let x = -X + 1.2; x < X - 1; x += 2.2) {
      b.box(1.5, 0.14, 0.06, x + 0.75, s * gap * 0.5, b.H - 0.06, { color: '#d8d8d8', hang: true });
      b.flat(
        1.42,
        0.08,
        x + 0.75,
        s * gap * 0.5,
        b.H - 0.062,
        { color: '#eef6ff', glow: true, hang: true },
        true,
      );
      b.lamp(x + 0.75, s * gap * 0.5, b.H - 0.4, '#e4f0ff', 0.28, 2.2);
    }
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
      if (side === 'N') {
        // The vending machine, humming.
        const u = -len * 0.08;
        b.box(0.9, 0.8, 1.85, u, 0.4, 0, { color: '#8a1a14' });
        b.panel(0.86, 1.8, u, 0.81, 0.93, HALF, {
          mat: b.texMat(b.tex(128, 256, art.vending(rng))),
          glow: true,
          color: '#c8c8c8',
        });
        b.lamp(u, 1.2, 1.2, '#e8f0ff', 0.35, 1.4);
      }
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
    // Lit from inside, so its trophies catch the eye from across the room.
    // Open-fronted: a lit back, sides, a plinth and a pediment with its name.
    const wood = { color: '#2a180a' };
    b.box(2.4, 0.06, 2.1, 0, 0.03, 0, wood);
    b.panel(2.2, 1.5, 0, 0.065, 1.3, HALF, { color: '#7a6a4a', glow: true });
    for (const s of [-1, 1]) b.box(0.1, 0.45, 2.1, s * 1.15, 0.225, 0, wood);
    b.box(2.4, 0.45, 0.55, 0, 0.225, 0, wood);
    b.box(2.5, 0.5, 0.1, 0, 0.22, 2.1, wood);
    b.panel(2.0, 0.18, 0, 0.47, 2.25, HALF, {
      mat: b.texMat(
        b.tex(256, 24, art.sign('CLUB HONOURS', '#d8b25a', '#1a0e06', 'bold 16px Georgia, serif')),
      ),
    });
    for (let s = 0; s < 3; s++) {
      const z = 0.6 + s * 0.48;
      b.box(2.2, 0.3, 0.025, 0, 0.25, z, { color: '#e8e0c8', glow: true });
      for (let i = 0; i < 4; i++) {
        const x = -0.78 + i * 0.52 + rng.range(-0.05, 0.05);
        const h = 0.26 + rng.next() * 0.16;
        b.box(0.08, 0.08, 0.04, x, 0.25, z + 0.025, { color: '#1a1a1a' });
        b.cyl(0.012, 0.012, h * 0.4, x, 0.25, z + 0.065, { color: '#d4af37' }, 6);
        b.cyl(
          0.07,
          0.03,
          h * 0.5,
          x,
          0.25,
          z + 0.065 + h * 0.4,
          { color: rng.next() < 0.7 ? '#f0c848' : '#e0e0e8', glow: true },
          10,
        );
      }
    }
    b.lamp(0, 0.8, 1.6, '#fff0d0', 0.7, 1.8);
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
  // Folding chairs under the honours board for the members who came to watch.
  chairs(b, 'N', { dist: t.hy + 2.3, len: 3.6, rows: 1, color: '#4a4e56', fill: 0.6 });
  // Bunting from the last presentation night, strung along the long walls under the ceiling.
  const flags = ['#c82828', '#e8e8e8', '#2850b8', '#e8c020', '#28883a'];
  for (const sy of [-1, 1]) {
    const y = sy * (Y - 0.25);
    const z = b.H - 0.08;
    b.rod(0.006, 2 * X, 0, y, z, { color: '#e8e0d0' });
    let k = 0;
    for (let x = -X + 0.3; x < X - 0.2; x += 0.26, k++) {
      // Two swags along each wall.
      const u = ((x + X) / X) % 1;
      const top = z - 0.18 * Math.sin(u * PI);
      const c = { color: flags[k % flags.length]! };
      const p = new Vector3(x - 0.08, y, top);
      const q = new Vector3(x + 0.08, y, top);
      const tip = new Vector3(x, y, top - 0.15);
      b.quad(p, q, tip, tip, c);
      b.quad(q, p, tip, tip, c);
    }
  }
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
  b.ambient.setRGB(0.27, 0.22, 0.165);
  b.focus = 0.35;
  b.reach = 5;
  // Softer tiles than black and white: high-contrast checks flicker as the camera moves.
  const floor = b.texMat(b.tile(b.tex(128, 128, art.checker('#a39780', '#6a5e4e')), 1.6));
  // White glazed tiles to shoulder height, cream above.
  const low = b.texMat(b.tile(b.tex(256, 256, art.metroTiles('#e4dcc8', '#a89e8a', rng)), 0.6));
  const high = b.texMat(b.tile(b.tex(128, 128, art.fleck('#cdbf9f', rng, 800)), 1));
  shell(b, { floor, low, high, dado: 1.3, trim: '#2a1408', ceiling: '#d8ccb0' });
  // A rug under the table: quiet, so the floor round the cloth doesn't flicker.
  b.flat(2 * t.hx + 2.6, 2 * t.hy + 2.4, 0, 0, 0.005, {
    mat: b.texMat(b.tile(b.tex(256, 256, art.carpet('#3a1a16', '#4a2620', '#5a3a24', rng, 0)), 1.0)),
  });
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
      // Big old mirrors either side, a table under each.
      for (const s of [-1, 1]) {
        const u = s * len * 0.3;
        picture(b, u, 2.05, 1.3, 1.1, b.texMat(b.tex(192, 160, art.mirror(rng))), '#b08a3a');
        sconce(b, u + s * 0.95, 2.2, '#ffd9a0', 0.35);
        b.cyl(0.3, 0.3, 0.03, u, 0.85, 0.74, { color: '#efeae0' }, 16);
        b.cyl(0.025, 0.025, 0.74, u, 0.85, 0, { color: '#1a1a1a' }, 6);
        b.cyl(0.2, 0.2, 0.02, u, 0.85, 0, { color: '#1a1a1a' }, 10);
        b.cyl(0.035, 0.03, 0.09, u + 0.1, 0.85, 0.77, { color: '#f0f0f0' }, 8);
        for (const k of [-1, 1]) {
          b.box(0.4, 0.4, 0.04, u + k * 0.5, 0.85, 0.45, { color: '#2a1408' });
          b.box(0.3, 0.3, 0.45, u + k * 0.5, 0.85, 0, { color: '#2a1408' });
          if (rng.next() < 0.6 * o.detail) seated(b, u + k * 0.5, 0.85, 0.45, k < 0 ? 0 : PI);
        }
      }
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
  b.ambient.setRGB(0.12, 0.125, 0.14);
  b.sky = 0.2;
  b.shadow = 0.8;
  b.focus = 0.35;
  b.reach = 9;
  b.crowd = { mute: 0.3, phones: 0.01 };
  const carpet = b.texMat(b.tile(b.tex(128, 128, art.fleck('#262a32', rng, 2000, 2)), 1));
  const walls = b.texMat(b.tile(b.tex(256, 256, art.brick('#3e424a', '#363a42', rng)), 1.8, 1.7));
  shell(b, { floor: carpet, high: walls, trim: '#101116', ceiling: '#1a1c22' });
  // A row of high windows along each long wall, daylight coming in over the seats.
  const sky = b.texMat(b.tex(128, 64, art.nightWindow(4, 2, '#a8b8c8', '#dce4ec')));
  for (const side of ['N', 'S'] as const)
    b.onWall(side, (len) => {
      for (let u = -len / 2 + 1.5; u < len / 2 - 1; u += 3) {
        b.panel(2.4, 1.1, u + 0.75, 0.02, 5.6, HALF, { mat: sky, glow: true, color: '#c8ccd4' });
        b.box(2.56, 0.12, 0.08, u + 0.75, 0.06, 5.0, { color: '#2a2c32' });
        b.lamp(u + 0.75, 1.5, 5.2, '#dfe8f4', 0.35, 4);
      }
    });
  // The roof: steel beams across the hall, a purlin along it.
  for (let x = -X + 1.5; x < X; x += 3.5) {
    b.box(0.18, 2 * Y, 0.35, x, 0, b.H - 0.35, { color: '#3a3e46', hang: true });
    for (const s of [-1, 1]) b.box(0.16, 0.16, b.H - 5.0, x, s * (Y - 0.1), 5.0, { color: '#3a3e46' });
  }
  for (const s of [-1, 0, 1])
    b.box(2 * X, 0.14, 0.14, 0, s * Y * 0.5, b.H - 0.5, { color: '#32363e', hang: true });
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
  return { b, mood: { bg: '#14161b', fog: [14, 36], hemi: 0.13, light: '#f4f6ff', power: 3.0 } };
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
  b.ambient.setRGB(0.26, 0.2, 0.145);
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
// The exhibition centre: a convention hall booked for the week. Steel roof, high-bay lamps,
// blockwork and a roller door; temporary bleachers, pipe and drape at the ends, sponsors' stands.

const exhibition: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const rows = 6;
  const depth = 0.8;
  const X = Math.max(9, t.hx + 7.5);
  const Y = Math.max(8.5, t.hy + 3.0 + rows * depth + 0.9);
  const b = new RoomBuilder(X, Y, 10, t, rng, o.detail);
  const accent = accentFor('exhibition', o.event) ?? BRAND.blue;
  // A hall lit from its roof: grey and even, the table still the brightest thing in it.
  b.ambient.setRGB(0.12, 0.128, 0.145);
  b.sky = 0.25;
  b.shadow = 0.8;
  b.focus = 0.35;
  b.reach = 9;
  b.crowd = { mute: 0.3, phones: 0.015 };
  const concrete = b.texMat(b.tile(b.tex(128, 128, art.fleck('#4a4b4e', rng, 2500)), 2));
  const blocks = b.texMat(b.tile(b.tex(256, 256, art.brick('#5a5d62', '#4e5156', rng)), 1.8, 1.7));
  shell(b, { floor: concrete, high: blocks, trim: '#3a3c40', ceiling: '#2a2c30' });
  // The hall's own floor markings: yellow lines for the stand bays, faded.
  for (const s of [-1, 1]) {
    b.flat(0.1, 2 * Y - 1, s * (X - 1.4), 0, 0.004, { color: '#8a7a2a' });
    b.flat(2 * X - 1, 0.1, 0, s * (Y - 0.9), 0.004, { color: '#8a7a2a' });
  }
  const fw = 2 * t.hx + 4.6;
  const fd = 2 * t.hy + 4.0;
  b.flat(fw, fd, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(fw, fd, 768, art.stageFloor(accent, fw, rng, '#1a1e26'))),
  });
  // The roof: steel trusses across the hall, high-bay lamps between them.
  const iron = { color: '#4a4e56', hang: true };
  for (let x = -X + 2; x < X; x += 4) {
    b.box(0.2, 2 * Y, 0.2, x, 0, b.H - 0.4, iron);
    b.box(0.16, 2 * Y, 0.16, x, 0, b.H - 1.6, iron);
    for (let y = -Y + 0.6; y < Y; y += 1.2) {
      b.box(0.08, 0.08, 1.1, x, y, b.H - 1.5, iron);
      // A diagonal brace in each panel: a strip each way, so it shows from both sides.
      const p = (yy: number, z: number, dx: number) => new Vector3(x + dx, yy, z);
      const y1 = Math.min(Y, y + 1.2);
      b.quad(
        p(y, b.H - 1.45, -0.04),
        p(y, b.H - 1.45, 0.04),
        p(y1, b.H - 0.4, 0.04),
        p(y1, b.H - 0.4, -0.04),
        iron,
      );
      b.quad(
        p(y1, b.H - 0.4, -0.04),
        p(y1, b.H - 0.4, 0.04),
        p(y, b.H - 1.45, 0.04),
        p(y, b.H - 1.45, -0.04),
        iron,
      );
    }
  }
  for (let x = -X + 4; x < X - 1; x += 4)
    for (let y = -Y + 2.5; y < Y - 1; y += 5) {
      b.cyl(0.32, 0.18, 0.3, x, y, b.H - 2.2, { color: '#5a5e66', hang: true }, 12);
      b.flat(0.6, 0.6, x, y, b.H - 2.202, { color: '#eef4ff', glow: true, hang: true, rot: PI / 4 }, true);
      b.lamp(x, y, b.H - 2.5, '#e8eeff', 0.5, 6);
    }
  const title = o.event ?? o.name ?? 'Exhibition Centre';
  const label = `${WORDMARK}  ·  ${title.toUpperCase()}`;
  // Temporary seating: aluminium bleachers with blue plastic seats, the event's name printed along
  // the front, a rail along the back.
  const printed = (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.board(label, accent)));
  for (const side of ['N', 'S'] as const) {
    const top = stand(b, side, {
      dist: t.hy + 3.0,
      len: 2 * t.hx + 5,
      rows,
      rise: 0.36,
      depth,
      base: 0.3,
      seat: '#2c4a7a',
      step: '#55585e',
      fill: 0.7,
      fascia: { h: 0.7, make: printed, lit: true, edge: '#9aa0a8' },
    });
    b.facing(side, t.hy + 3.0, () => {
      b.rod(0.025, 2 * t.hx + 5, 0, rows * depth, top + 1.0, { color: '#a0a4aa' });
      for (let x = -t.hx - 2.5; x <= t.hx + 2.5; x += 1.5)
        b.cyl(0.02, 0.02, 1.0, x, rows * depth, top, { color: '#a0a4aa' }, 6);
    });
  }
  // Pipe and drape at both ends of the floor: black, plain behind the far rail.
  const dX = t.hx + 3.0;
  const dW = 2 * t.hy + 3.8;
  const drape = b.texMat(b.tile(b.tex(128, 64, art.drape('#111216')), 1.2, 2.4));
  for (const s of [-1, 1]) {
    b.panel(dW, 2.4, s * dX, 0, 1.2, s < 0 ? 0 : PI, { mat: drape });
    b.panel(dW, 2.4, s * (dX + 0.01), 0, 1.2, s < 0 ? PI : 0, { mat: drape });
    for (let y = -dW / 2; y <= dW / 2 + 0.01; y += dW / 4) {
      b.cyl(0.02, 0.02, 2.45, s * dX, y, 0, { color: '#3a3c42' }, 6);
      b.box(0.35, 0.35, 0.02, s * dX, y, 0, { color: '#2a2c30' });
    }
    b.rod(0.02, dW, s * dX, 0, 2.45, { color: '#3a3c42', rot: HALF });
  }
  // Boards round the floor, printed, in front of the drapes.
  const boardMat = b.texMat(b.texFor(2 * t.hy + 3.6, 0.55, 64, art.board(label, accent, 0.4)));
  for (const s of [-1, 1])
    b.panel(2 * t.hy + 3.6, 0.55, s * (t.hx + 2.5), 0, 0.28, s < 0 ? 0 : PI, { mat: boardMat });
  // The big screen at the east end on a ground-stacked truss, over the drape; the scoreboard at
  // the west end the same way.
  const truss = { color: '#9aa0a8' };
  const ends: [number, MeshBasicMaterial, number, number][] = [
    [1, b.texMat(b.tex(640, 300, art.screen(title, o.event ? (o.name ?? '') : 'Live', accent))), 6.4, 3.0],
    [-1, b.texMat(b.tex(512, 288, art.scoreboard(title, rng, accent))), 3.6, 2.0],
  ];
  for (const [s, mat, w, h] of ends) {
    const x = s * (X - 1.0);
    const z = 2.6 + h / 2;
    for (const k of [-1, 1]) b.box(0.3, 0.3, z + h / 2 + 0.3, x, (k * (w + 0.4)) / 2, 0, truss);
    b.box(0.3, w + 0.7, 0.3, x, 0, z + h / 2, truss);
    b.panel(w, h, x - s * 0.16, 0, z, s > 0 ? PI : 0, { mat, glow: true });
    b.lamp(x - s * 2, 0, z, accent, 0.35, 3);
  }
  // A roller door and the fire exits on the walls.
  const door = b.texMat(b.tex(128, 128, art.shutter('#6a6e76')));
  b.onWall('N', (len) => {
    b.panel(4.2, 4.6, len * 0.32, 0.03, 2.3, HALF, { mat: door });
    b.box(4.6, 0.3, 0.35, len * 0.32, 0.15, 4.6, { color: '#4a4e56' });
  });
  const exit = b.texMat(
    b.tex(128, 48, art.sign('EXIT', '#ffffff', '#16883a', 'bold 30px Arial, sans-serif')),
  );
  for (const side of ['N', 'S', 'E', 'W'] as const)
    b.onWall(side, (len) =>
      b.panel(0.5, 0.19, -len * 0.38, 0.04, 2.7, HALF, { mat: exit, glow: true, color: '#d0ffd8' }),
    );
  // Sponsors' stands in the corners, behind the drapes: a lit header, a counter, someone on it.
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const x = sx * (dX + 2.2);
      const y = sy * (t.hy + 4.2);
      b.push(x, y, Math.atan2(-y, -x) - HALF);
      const name = art.SPONSORS[rng.int(art.SPONSORS.length)]!;
      b.flat(2.6, 2.0, 0, 0.3, 0.006, { color: sx > 0 ? '#2a3a5a' : '#3a2a2a' });
      b.box(2.6, 0.06, 2.4, 0, 1.3, 0, { color: '#30323a' });
      b.box(2.6, 0.07, 0.12, 0, 1.3, 1.6, { color: sx > 0 ? accent : BRAND.yellow });
      b.panel(2.4, 0.5, 0, 1.26, 2.85, -HALF, {
        mat: b.texMat(b.tex(256, 52, art.sign(name, BRAND.ink, BRAND.navy, display(36)))),
        glow: true,
      });
      b.box(1.2, 0.5, 1.0, 0.2, 0.5, 0, { color: '#c8c8cc' });
      b.box(1.2, 0.02, 0.2, 0.2, 0.24, 0.7, { color: accent, glow: true });
      b.lamp(0, 0, 2.6, '#ffffff', 0.4, 2.2);
      if (o.detail > 0.6) standing(b, -0.6, 0.6, -HALF, true);
      if (rng.next() < 0.6 * o.detail) standing(b, 0.5, -0.4, HALF + rng.range(-0.5, 0.5));
      b.pop();
    }
  cornerTowers(b, {
    x: t.hx + 3.4,
    y: t.hy + 2.4,
    h: 2.6,
    accent,
    size: 1.0,
    body: '#2a2c32',
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
  });
  tableLamp(b, 'rig');
  return { b, mood: { bg: '#1a1c20', fog: [16, 40], hemi: 0.16, light: '#ffffff', power: 3.1 } };
};

// -----------------------------------------------------------------------------------------------
// The theatre: red velvet and gilt, close and hushed. A horseshoe of three tiers (stalls, dress
// circle, upper circle) right up to the table on three sides; the proscenium arch on the fourth,
// with a box either side of it and the players' way in through the curtain.

const theatre: Make = (t, o) => {
  const rng = new Rng(o.seed);
  // The closest any room's seats come to the table.
  const dy = t.hy + 2.0;
  const dx = t.hx + 2.2;
  const tiers = [
    // Stalls, the dress circle over their back rows, the upper circle above that.
    { rows: 5, depth: 0.8, rise: 0.26, base: 0.45, set: 0, from: 0 },
    { rows: 4, depth: 0.85, rise: 0.42, base: 3.2, set: 2.3, from: 2.7 },
    { rows: 3, depth: 0.85, rise: 0.5, base: 5.9, set: 4.0, from: 5.4 },
  ];
  const back = (k: number) => tiers[k]!.set + tiers[k]!.rows * tiers[k]!.depth;
  const Y = dy + back(2) + 0.3;
  const X = dx + back(2) + 0.3;
  // The proscenium: the front of the stage, across the east end.
  const xp = dx + 2.3;
  const b = new RoomBuilder(X, Y, 9.6, t, rng, o.detail);
  const accent = accentFor('theatre', o.event) ?? BRAND.purple;
  const red = '#5a1018';
  const velvet = '#6e1420';
  const gold = '#c9a24a';
  b.ambient.setRGB(0.15, 0.085, 0.075);
  b.sky = 0.1;
  b.shadow = 0.85;
  b.focus = 0.35;
  b.reach = 7;
  b.crowd = { mute: 0.5, phones: 0.004 };
  const wall = b.texMat(b.tile(b.tex(128, 128, art.wallpaper('#2a0a0e', '#3a1216', true)), 0.9));
  shell(b, { floor: '#1a0608', high: wall, ceiling: '#1c0c0a' });
  // A deep red carpet round the table, a fine gold line round its edge.
  b.flat(2 * dx, 2 * dy, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(2 * dx, 2 * dy, 768, art.stageFloor(gold, 2 * dx, rng, '#2a080c'))),
  });
  const front = (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.gilt('#3a0c12', gold)));
  // The stalls stop short of the proscenium, where the boxes are.
  const runN = X + xp - 1.7;
  const midN = (xp - 1.7 - X) / 2;
  tiers.forEach((tier, k) => {
    const opts = {
      rows: tier.rows,
      rise: tier.rise,
      depth: tier.depth,
      base: tier.base,
      seat: velvet,
      step: '#1c0a0a',
      fill: k === 0 ? 0.95 : 0.88,
      formal: true,
      from: tier.from,
      fascia: { h: k === 0 ? 0.42 : 0.75, make: front, lit: true },
    };
    for (const side of ['N', 'S'] as const) {
      b.push(midN, 0);
      stand(b, side, { ...opts, dist: dy + tier.set, len: runN });
      b.pop();
    }
    stand(b, 'W', { ...opts, dist: dx + tier.set, len: 2 * (dy + tier.set) });
    // Lamps along each circle's front light the gilt and the faces in the front rows.
    if (k > 0)
      for (const s of [-1, 1])
        for (let x = -X + 2; x < xp - 2; x += 3)
          b.lamp(x, s * (dy + tier.set - 0.5), tier.from + 1.2, '#ffcf96', 0.35, 2.2);
  });
  // Footlights: a line of warm lamps along the foot of the stalls' front.
  for (const s of [-1, 1]) {
    for (let x = -dx + 0.3; x < xp - 1.9; x += 0.5)
      b.box(0.08, 0.03, 0.05, x, s * (dy - 0.07), 0.04, { color: '#ffd9a0', glow: true });
    b.lamp(0, s * (dy - 0.3), 0.15, '#ffb060', 0.35, 2.4);
  }
  for (let y = -dy + 0.3; y < dy; y += 0.5)
    b.box(0.03, 0.08, 0.05, -dx + 0.07, y, 0.04, { color: '#ffd9a0', glow: true });

  // The east end: the proscenium arch, gilt, with the curtain (and the way in) behind it.
  const title = o.event ?? o.name ?? 'The Forge Theatre';
  const ow = 2 * dy + 1.2; // the opening
  const oh = 6.2;
  const pd = X - xp; // from the arch to the east wall
  b.push(xp, 0);
  // The wall the arch is set in, either side of and above the opening.
  for (const s of [-1, 1]) {
    const w = Y - ow / 2;
    b.box(0.4, w, b.H, 0, s * (ow / 2 + w / 2), 0, { color: '#2a0a0e' });
  }
  b.box(0.4, ow, b.H - oh, 0, 0, oh, { color: '#2a0a0e' });
  // The gilt frame round the opening.
  const giltMat = { color: gold };
  for (const s of [-1, 1]) b.box(0.5, 0.45, oh, -0.05, s * (ow / 2 + 0.2), 0, giltMat);
  b.box(0.5, ow + 0.9, 0.55, -0.05, 0, oh, giltMat);
  b.box(0.52, ow + 1.1, 0.12, -0.05, 0, oh + 0.55, { color: art.shade(gold, -40) });
  // The pelmet: a short drape across the top of the opening.
  b.panel(ow, 0.9, -0.3, 0, oh - 0.45, PI, {
    mat: b.texMat(b.tile(b.tex(128, 64, art.drape('#7a1622')), 0.8, 0.9)),
  });
  // The scoreboard in the arch, over the pelmet.
  b.panel(3.6, 1.35, -0.31, 0, oh + 1.55, PI, {
    mat: b.texMat(b.tex(512, 192, art.scoreboard(title, rng, accent))),
    glow: true,
  });
  b.lamp(-1.5, 0, oh - 0.6, '#ffcf96', 0.8, 3.5);
  for (const s of [-1, 1]) b.lamp(-1.2, s * (ow / 2), 1.8, '#ffcf96', 0.6, 2.6);
  b.pop();
  // The house curtain, behind the opening: deep red, the middle dark (it is behind the far rail).
  b.push(xp + Math.min(1.2, pd - 0.3), 0);
  b.panel(ow, oh, 0, 0, oh / 2, PI, {
    mat: b.texMat(b.tile(b.tex(128, 64, art.drape('#3a080e')), 0.9, oh)),
  });
  // The way in: a slit in the curtain, a little light behind it.
  b.panel(1.1, 2.4, -0.01, 0, 1.2, PI, { color: '#0a0204' });
  b.lamp(-0.6, 0, 2.8, accent, 0.25, 2.2);
  b.pop();
  // The stage apron: a step up in front of the curtain.
  b.box(pd - 0.2, ow, 0.18, xp + (pd - 0.2) / 2, 0, 0, { color: '#2a1410' });
  // A box either side of the arch: two stacked, gilt-fronted, a few people in each.
  for (const s of [-1, 1]) {
    const y = s * (dy + 0.75);
    const x = xp - 0.85;
    b.box(1.5, 1.6, 2.4, x, s * (dy + 0.8 + 0.2), 0, { color: '#1c0a0a' });
    for (const z of [2.6, 4.9]) {
      b.box(1.5, 1.4, 0.2, x, y + s * 0.3, z - 0.2, { color: '#1c0a0a' });
      b.panel(1.5, 0.8, x, y - s * 0.4, z + 0.4, s > 0 ? -HALF : HALF, {
        mat: front(1.5, 0.8),
      });
      for (const k of [-1, 1]) seated(b, x + k * 0.35, y + s * 0.25, z + 0.05, -s * HALF, true);
      b.lamp(x, y - s * 0.6, z + 1.3, '#ffbf80', 0.4, 1.8);
      // A swag of velvet over each box.
      b.box(1.6, 0.12, 0.3, x, y - s * 0.4, z + 1.8, { color: red });
    }
  }
  // Follow-spots on the back of the upper circle, in the corners.
  for (const sy of [-1, 1]) {
    const y = sy * (Y - 0.8);
    b.box(0.5, 0.3, 0.3, -X + 1.2, y, tiers[2]!.base + 3 * 0.5 + 0.5, { color: '#151515' });
    b.disc(0.1, -X + 1.46, y, tiers[2]!.base + 3 * 0.5 + 0.65, 0, { color: '#fff2d8', glow: true }, 12);
  }
  // A great chandelier high over the stalls.
  chandelier(b, -dx * 0.3, 0, 8.0, 2.2, 1.0);
  // House lights, low.
  for (const [x, y] of [
    [0, Y - 1],
    [0, -Y + 1],
    [-X + 1, 0],
  ] as const)
    b.lamp(x, y, 7.5, '#ffd8a8', 0.4, 4);
  // The table's light: a long canopy in a brass frame, a bar of stage lanterns each side.
  tableLamp(b, 'canopy', { frame: '#4a3818' });
  for (const s of [-1, 1]) {
    const y = s * (t.hy + 1.0);
    const z = t.top + 2.7;
    b.rod(0.03, 2 * t.hx + 1.4, 0, y, z, { color: '#1a1a1a', hang: true });
    for (let i = 0; i < 5; i++) {
      const x = -t.hx + (i * 2 * t.hx) / 4;
      b.box(0.16, 0.2, 0.22, x, y, z - 0.28, { color: '#111', hang: true });
      b.flat(0.11, 0.11, x, y - s * 0.02, z - 0.282, { color: '#fff2dc', glow: true, hang: true }, true);
    }
  }
  return { b, mood: { bg: '#0d0405', fog: [12, 28], hemi: 0.07, light: '#fff4e4', power: 3.2 } };
};

// -----------------------------------------------------------------------------------------------
// The palace: a Victorian great hall in the afternoon, daylight coming down through its glass and
// iron vault. Parquet, a green carpet under the table, timber galleries in two storeys on cast-iron
// columns, oxblood leather, brass and gilt: the one major that isn't played in the dark.

const palace: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const dy = t.hy + 2.8;
  const dx = t.hx + 3.2;
  const low = { rows: 5, depth: 0.9, rise: 0.32, base: 0.5 };
  const up = { rows: 3, depth: 0.9, rise: 0.42, base: 4.0, set: 3.1, from: 3.4 };
  const lowDeep = low.rows * low.depth;
  const Y = dy + up.set + up.rows * up.depth + 0.5;
  const X = dx + lowDeep + 2.0;
  const spring = 8.5;
  const b = new RoomBuilder(X, Y, spring + Y, t, rng, o.detail);
  const accent = accentFor('palace', o.event) ?? BRAND.purple;
  const gold = '#c9a24a';
  const brass = '#a8822e';
  const iron = '#2c2e34';
  const wood = '#3a2414';
  const leather = '#5e2218';
  const day = '#eef2f8';
  // Daylight: a soft, cool light from above that reaches everywhere.
  b.ambient.setRGB(0.17, 0.16, 0.145);
  b.sky = 0.45;
  b.shadow = 0.75;
  b.focus = 0.32;
  b.reach = 9;
  b.crowd = { mute: 0.2, phones: 0 };
  const bricks = b.texMat(b.tile(b.tex(256, 256, art.brick('#7a5038', '#5e4434', rng)), 1.0, 0.6));
  b.flat(2 * X, 2 * Y, 0, 0, 0.002, {
    mat: b.texMat(b.tile(b.tex(256, 256, art.planks('#6a4428', rng, 8, true)), 1.4)),
  });
  // The carpet the table stands on: deep indigo with a faint gold lattice (dark, so the cloth stands
  // out against it in daylight), a gold border round it.
  b.flat(2 * dx, 2 * dy, 0, 0, 0.005, {
    mat: b.texMat(b.tile(b.tex(256, 256, art.carpet('#100d1e', '#1a1628', '#2a2418', rng, 1)), 1.1)),
  });
  for (const s of [-1, 1]) {
    b.flat(2 * dx, 0.12, 0, s * (dy - 0.06), 0.007, { color: gold });
    b.flat(0.12, 2 * dy, s * (dx - 0.06), 0, 0.007, { color: gold });
  }
  // The long walls: brick, a row of tall arched windows full of daylight above the galleries.
  const sky = b.texMat(b.tex(128, 256, art.nightWindow(3, 6, '#b8c8d8', '#e8eef4', true)));
  for (const side of ['N', 'S'] as const)
    b.onWall(side, (len) => {
      b.panel(len, spring, 0, 0, spring / 2, HALF, { mat: bricks });
      for (let u = -len / 2 + 2.5; u < len / 2 - 2; u += 3.4) {
        b.panel(1.5, 2.2, u, 0.02, spring - 1.6, HALF, { mat: sky, glow: true, color: '#d8dce4' });
        b.arch(0.75, u, 0.02, spring - 0.5, HALF, { mat: sky, glow: true, color: '#d8dce4' });
        b.box(1.7, 0.1, 0.08, u, 0.05, spring - 2.78, { color: '#d8d0c0' });
      }
    });
  for (const side of ['E', 'W'] as const)
    b.onWall(side, (len) => {
      b.panel(len, spring, 0, 0, spring / 2, HALF, { mat: bricks });
      b.arch(len / 2, 0, 0, spring, HALF, { mat: bricks });
    });
  // The rose window over the stage, and a clock over the west gallery.
  b.onWall('E', () =>
    b.disc(
      3.4,
      0,
      0.05,
      spring + 2.6,
      HALF,
      { mat: b.texMat(b.tex(512, 512, art.rose(rng))), glow: true },
      40,
    ),
  );
  b.onWall('W', () => {
    b.disc(0.95, 0, 0.06, 6.6, HALF, { mat: b.texMat(b.tex(256, 256, art.clockFace(3, 10))) }, 32);
    b.lamp(0, 1.2, 6.6, '#fff0d8', 0.4, 2);
  });
  vault(b, spring, 16, { iron: '#4a4c56', glass: '#c8d6e6', ribs: '#3a3c44', ribEvery: 3.4 });
  // The daylight itself, from high in the vault.
  for (let x = -X + 3; x < X; x += 6)
    for (const s of [-1, 0, 1]) b.lamp(x, s * Y * 0.5, spring + Y * 0.7, day, 0.9, 14);
  // Galleries: a lower one on three sides; an upper one along each long side, carried on iron
  // columns that stand among the lower seats.
  const board = (len: number, h: number) =>
    b.texMat(b.texFor(len, h, 64, art.signwritten(WORDMARK, '#1c1833', gold, 0.3)));
  const panels = b.texMat(b.tile(b.tex(256, 128, art.panelling('#4a2c16', 3)), 1.4, 0.8));
  const lower = {
    ...low,
    seat: leather,
    step: wood,
    fill: 0.85,
    formal: true,
    fascia: { h: 0.85, make: board, lit: true },
  };
  for (const side of ['N', 'S'] as const) stand(b, side, { ...lower, dist: dy, len: 2 * dx });
  stand(b, 'W', { ...lower, dist: dx, len: 2 * dy });
  for (const side of ['N', 'S'] as const)
    stand(b, side, {
      rows: up.rows,
      depth: up.depth,
      rise: up.rise,
      base: up.base,
      from: up.from,
      seat: leather,
      step: wood,
      fill: 0.8,
      formal: true,
      dist: dy + up.set,
      len: 2 * X - 0.4,
      fascia: { h: 0.9, mat: panels, lit: true, edge: brass },
    });
  // Brass rails along the lower gallery's front.
  for (const s of [-1, 1]) b.rod(0.025, 2 * dx, 0, s * (dy + 0.02), 1.0, { color: brass });
  b.rod(0.025, 2 * dy, -dx - 0.02, 0, 1.0, { color: brass, rot: HALF });
  // The corners: panelled blocks between the lower galleries.
  for (const sy of [-1, 1])
    b.box(X - dx, lowDeep, low.base + low.rows * low.rise + 0.4, -(dx + X) / 2, sy * (dy + lowDeep / 2), 0, {
      color: wood,
    });
  // Cast-iron columns under the upper gallery, with a gilt capital.
  for (const s of [-1, 1])
    for (let x = -X + 1.6; x < X - 0.5; x += 3.4) {
      const y = s * (dy + up.set + 0.15);
      b.cyl(0.11, 0.13, up.from, x, y, 0, { color: iron }, 10);
      b.cyl(0.22, 0.12, 0.3, x, y, up.from - 0.3, { color: gold }, 10);
    }
  // Chandeliers, low enough to be seen, over the corners of the floor.
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) chandelier(b, sx * (dx - 0.8), sy * (dy - 0.3), 4.6, 1.4, 0.8);
  // The east end: a stage with the screen in a gilt frame, and the walk-on arch.
  const title = o.event ?? o.name ?? 'Kingsmere Palace';
  b.onWall('E', (len) => {
    b.box(Math.min(len - 2, 14), 1.0, 0.8, 0, 0.5, 0, { color: wood });
    b.box(8.5, 0.2, 4.5, 0, 0.32, 2.75, { color: gold });
    b.panel(8, 4, 0, 0.43, 5.0, HALF, {
      mat: b.texMat(b.tex(800, 400, art.screen(title, o.event ? (o.name ?? '') : 'Live', accent))),
      glow: true,
    });
    for (const s of [-1, 1]) {
      b.box(0.3, 0.3, 3.2, s * 1.7, 2.4, 0, { color: iron });
      b.cyl(0.26, 0.16, 0.3, s * 1.7, 2.4, 3.2, { color: gold }, 10);
      b.lamp(s * 1.7, 2.9, 1.4, '#ffe0b0', 0.4, 2.0);
    }
    b.box(3.7, 0.3, 0.4, 0, 2.4, 3.3, { color: iron });
    b.panel(3.0, 0.3, 0, 2.24, 3.5, HALF, {
      mat: b.texMat(b.tex(512, 52, art.sign(WORDMARK, gold, '#1a120a', display(36)))),
    });
  });
  // Brass lamp standards at the corners of the carpet, with the event on a plaque: the old palace's
  // take on the tour's corner columns.
  cornerTowers(b, {
    x: dx + 0.9,
    y: dy + 0.9,
    h: 2.4,
    accent: gold,
    cap: 'lit',
    body: wood,
    size: 0.9,
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
    only: [
      [1, -1],
      [1, 1],
    ],
  });
  tableLamp(b, 'canopy', { frame: brass, warm: '#fff4e0' });
  return { b, mood: { bg: '#3a3630', fog: [20, 60], hemi: 0.22, light: '#fff8ec', power: 3.0 } };
};

// -----------------------------------------------------------------------------------------------
// The arena: the biggest room in the game. A two-tier bowl all the way round, a ribbon of LED
// between the tiers, white light on the stage and coloured beams cutting through the dark above
// the crowd, the screens hung over the table and the walk-on through the stand.

const arena: Make = (t, o) => {
  const rng = new Rng(o.seed);
  const dy = t.hy + 4.0;
  const dx = t.hx + 4.4;
  const lower = { rows: 11, depth: 0.85, rise: 0.45, base: 0.9 };
  const lowTop = lower.base + lower.rows * lower.rise;
  const lowDeep = lower.rows * lower.depth;
  // The upper tier: its front over the lower tier's back rows, drawn as one picture of a crowd.
  const up = { set: lowDeep - 1.2, from: lowTop + 0.9, rows: 10, depth: 0.85, rise: 0.55 };
  const upDeep = up.rows * up.depth;
  const X = dx + up.set + upDeep + 0.8;
  const Y = dy + up.set + upDeep + 0.8;
  const b = new RoomBuilder(X, Y, 26, t, rng, o.detail);
  const accent = accentFor('arena', o.event) ?? BRAND.purple;
  const hot = '#e040c0';
  b.ambient.setRGB(0.04, 0.035, 0.055);
  b.shadow = 0.85;
  b.focus = 0.45;
  b.reach = 12;
  b.crowd = { mute: 0.25, phones: 0.06 };
  const wall = b.texMat(
    b.tex(16, 512, art.haze(accent, (up.from + up.rows * up.rise + 1.5) / b.H, '#040308')),
  );
  shell(b, { floor: '#08070c', high: wall, ceiling: '#030305' });
  b.flat(2 * dx, 2 * dy, 0, 0, 0.005, {
    mat: b.texMat(b.texFor(2 * dx, 2 * dy, 768, art.stageFloor(accent, 2 * dx, rng, '#08080c'))),
  });
  // A line of light set into the floor round the stage.
  for (const s of [-1, 1]) {
    b.flat(2 * dx - 1.2, 0.1, 0, s * (dy - 1.5), 0.008, { color: mix(accent, '#ffffff', 0.3), glow: true });
    b.flat(0.1, 2 * dy - 3.0, s * (dx - 0.6), 0, 0.008, { color: mix(accent, '#ffffff', 0.3), glow: true });
  }
  const title = o.event ?? o.name ?? 'Northgate Arena';
  const board = (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent)));
  const endBoard = (len: number, h: number) => b.texMat(b.texFor(len, h, 64, art.ledBoard(rng, accent, 0.4)));
  // Seats in blocks of colour, as arenas paint them: purple low down, then charcoal.
  const common = {
    ...lower,
    seat: '#3a2a70',
    step: '#0d0c14',
    fill: 0.9,
    fascia: { h: 0.9, make: board, edge: accent },
  };
  const gap = 3.2;
  const gapAt = dx * 0.55;
  stand(b, 'N', { ...common, dist: dy, len: 2 * dx, gap, gapAt });
  stand(b, 'S', { ...common, dist: dy, len: 2 * dx });
  const ends = { ...common, fascia: { ...common.fascia, make: endBoard } };
  stand(b, 'W', { ...ends, dist: dx, len: 2 * dy });
  stand(b, 'E', { ...ends, dist: dx, len: 2 * dy });
  // The corners of the lower bowl, dark, with the event up a column at the front of each.
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      b.box(
        lowDeep - 1.7,
        lowDeep - 1.7,
        lowTop + 1.2,
        sx * (dx + 1.7 + (lowDeep - 1.7) / 2),
        sy * (dy + 1.7 + (lowDeep - 1.7) / 2),
        0,
        {
          color: '#0a090f',
        },
      );
  cornerTowers(b, {
    x: dx + 0.9,
    y: dy + 0.9,
    h: 2.6,
    accent,
    size: 1.2,
    mat: b.texMat(b.tex(280, 200, art.towerPanel(accent, title))),
  });
  // The ribbon of LED between the tiers, all the way round.
  const ribbonZ = lowTop + 1.2;
  const crowdTex = b.texMat(
    b.tile(b.tex(512, 512, art.crowdRows('#26232e', rng, 10, 0.88, 0.05)), 8.8, upDeep * 1.2),
  );
  for (const side of ['N', 'S', 'E', 'W'] as const) {
    const along = side === 'N' || side === 'S';
    const dist = (along ? dy : dx) + up.set;
    const len = 2 * ((along ? dx : dy) + up.set);
    b.facing(side, dist, () => {
      b.panel(len, 0.8, 0, -0.01, ribbonZ + 0.4, -HALF, {
        mat: board(len, 0.8),
        glow: true,
        color: '#d8d8d8',
      });
      b.box(len, 0.1, 0.03, 0, -0.04, ribbonZ + 0.8, { color: hot, glow: true });
      // The upper tier: a slope of crowd from the ribbon to the roof's edge.
      const z0 = ribbonZ + 0.85;
      const z1 = z0 + up.rows * up.rise;
      b.quad(
        new Vector3(len / 2, 0, z0),
        new Vector3(-len / 2, 0, z0),
        new Vector3(-len / 2, upDeep, z1),
        new Vector3(len / 2, upDeep, z1),
        { mat: crowdTex, color: '#6a6878', glow: true },
        Math.max(2, Math.round(len / 2)),
      );
      // Its underside, over the back of the lower tier.
      b.box(len, upDeep, 0.3, 0, upDeep / 2, ribbonZ - 0.2, { color: '#08080c' });
      // A second ribbon round the top of the bowl.
      b.panel(len + 2 * upDeep, 0.6, 0, upDeep + 0.05, z1 + 1.0, -HALF, {
        mat: board(len + 2 * upDeep, 0.6),
        glow: true,
        color: '#a0a0a0',
      });
    });
  }
  // The upper tier's corners.
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      b.box(
        upDeep,
        upDeep,
        ribbonZ + up.rows * up.rise + 1,
        sx * (X - upDeep / 2 - 0.8),
        sy * (Y - upDeep / 2 - 0.8),
        0,
        {
          color: '#08080c',
        },
      );
  // Floor seats along the long sides: a row of little tables, each with its lamp, between the
  // stage and the stands (the best seats in the house, and warm points of light either side of the
  // view down the table).
  for (const s of [-1, 1])
    b.facing(s < 0 ? 'S' : 'N', dy - 1.0, () => {
      for (let x = -dx + 1.4; x < dx - 1.2; x += 1.6) {
        if (s > 0 && Math.abs(x - gapAt) < gap / 2 + 0.6) continue;
        b.cyl(0.32, 0.32, 0.04, x, 0.2, 0.72, { color: '#14121a' }, 14);
        b.cyl(0.04, 0.2, 0.72, x, 0.2, 0, { color: '#111' }, 8);
        b.cyl(0.05, 0.06, 0.14, x, 0.2, 0.76, { color: '#ffc880', glow: true }, 10);
        b.lamp(x, -0.1, 1.0, '#ffb870', 0.6, 1.4);
        for (const k of [-1, 1]) {
          b.box(0.42, 0.42, 0.45, x + k * 0.42, 0.55, 0, { color: '#2a2540' });
          if (rng.next() < 0.8 * o.detail) seated(b, x + k * 0.42, 0.5, 0.45, -HALF, true);
        }
      }
    });
  // The walk-on: a lit tunnel through the stand.
  b.facing('N', dy, () => {
    b.push(gapAt, 0);
    b.box(gap, lowDeep, 0.25, 0, lowDeep / 2, 2.8, { color: '#0a0a0c' });
    for (const s of [-1, 1])
      b.box(0.08, 0.08, 2.8, s * (gap / 2 - 0.05), 0.04, 0, { color: accent, glow: true });
    b.box(gap - 0.02, 0.08, 0.08, 0, 0.04, 2.8, { color: accent, glow: true });
    b.panel(gap - 0.2, 2.8, 0, lowDeep - 0.1, 1.4, -HALF, {
      color: mix(BRAND.night, accent, 0.25),
      glow: true,
    });
    b.lamp(0, 1, 1.5, accent, 0.7, 3);
    b.pop();
  });
  // The centre-hung screens.
  const hz = 13;
  b.box(6.4, 4.0, 3.2, 0, 0, hz, { color: '#0a0a0c', hang: true });
  const sb = b.texMat(b.tex(512, 288, art.scoreboard(title, rng, accent)));
  b.panel(6.0, 2.9, 0, 2.01, hz + 1.6, HALF, { mat: sb, glow: true, hang: true });
  b.panel(6.0, 2.9, 0, -2.01, hz + 1.6, -HALF, { mat: sb, glow: true, hang: true });
  b.panel(3.6, 2.9, 3.21, 0, hz + 1.6, 0, { mat: sb, glow: true, hang: true });
  b.panel(3.6, 2.9, -3.21, 0, hz + 1.6, PI, { mat: sb, glow: true, hang: true });
  b.box(6.5, 4.1, 0.06, 0, 0, hz - 0.03, { color: hot, glow: true, hang: true });
  b.box(6.5, 4.1, 0.06, 0, 0, hz + 3.2, { color: accent, glow: true, hang: true });
  b.cyl(0.05, 0.05, b.H - hz - 3.2, 0, 0, hz + 3.2, { color: '#222', hang: true }, 6);
  // The lighting grid, its moving heads, and their beams slanting down through the haze to the
  // front of the stands. Beams stay in the corners, clear of the view down the table.
  const gz = b.H - 3;
  for (let x = -X + 3; x < X; x += 5) b.box(0.6, 2 * Y, 0.4, x, 0, gz, { color: '#18181e', hang: true });
  const beamMat = b.beamMat(b.tex(32, 128, art.beam()));
  for (const sy of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const u = -1 + (2 * i) / 3;
      const top = new Vector3(u * dx * 0.5, sy * dy * 0.35, gz - 0.4);
      const depth = 3.5 + (i % 2) * 2;
      const foot = new Vector3(
        u * dx * 1.1 + (i % 2 ? 1.5 : -1.5),
        sy * (dy + depth),
        lower.base + (depth / lower.depth) * lower.rise + 0.6,
      );
      const dir = foot.clone().sub(top);
      const side = new Vector3(-dir.y, dir.x, 0).normalize();
      b.quad(
        top.clone().addScaledVector(side, -0.12),
        top.clone().addScaledVector(side, 0.12),
        foot.clone().addScaledVector(side, 0.9),
        foot.clone().addScaledVector(side, -0.9),
        { mat: beamMat, color: i % 2 ? hot : '#c8b8ff', glow: true },
      );
      b.box(0.4, 0.4, 0.45, top.x, top.y, top.z - 0.05, { color: '#111', hang: true });
      b.ball(0.12, top.x, top.y, top.z - 0.08, { color: '#ffffff', glow: true, hang: true }, 8);
    }
  // House lights, low; a wash of colour along the front of the bowl.
  for (const [x, y] of [
    [0, Y - 4],
    [0, -Y + 4],
    [X - 4, 0],
    [-X + 4, 0],
  ] as const)
    b.lamp(x, y, ribbonZ + 4, '#ffe8d0', 0.5, 7);
  for (const s of [-1, 1]) {
    b.lamp(0, s * (dy + 0.5), 0.6, accent, 0.5, 3);
    b.lamp(s * (dx + 0.5), 0, 0.6, hot, 0.35, 2.5);
  }
  tableLamp(b, 'rig');
  return { b, mood: { bg: '#030208', fog: [24, 70], hemi: 0.06, light: '#ffffff', power: 3.5 } };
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
