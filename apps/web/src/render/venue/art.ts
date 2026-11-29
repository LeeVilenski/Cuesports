import { Rng } from '@cuesports/shared';
import { alpha, BRAND, body, display, mix, WORDMARK } from './brand';

/**
 * Canvas art for the rooms: floors, walls, signs, boards and screens. Each function draws a whole
 * canvas. Every name, sponsor and title on them is made up.
 */

type G = CanvasRenderingContext2D;

export const SURNAMES = [
  'Doyle',
  'Shah',
  'Lenz',
  'Marlow',
  'Fenn',
  'Burke',
  'Osei',
  'Okafor',
  'Tanaka',
  'Hale',
  'Cruz',
  'Grant',
  'Petrov',
  'Nilsen',
  'Ashby',
  'Kerr',
  'Moreau',
  'Varga',
  'Quinn',
  'Rourke',
  'Sato',
  'Pryce',
];

export const SPONSORS = [
  'KESTREL',
  'NORTHLIGHT',
  'BAIZE & CO',
  'TIDEWAY',
  'ORBIT CUES',
  'HALCYON',
  'REDSTONE',
  'MERIDIAN',
  'FALCON TAPS',
  'BLUEFIN',
  'GREYHAWK',
  'LANTERN',
];

function noise(g: G, w: number, h: number, n: number, alpha: number, rng: Rng, light = false): void {
  for (let i = 0; i < n; i++) {
    const s = light ? 255 : 0;
    g.fillStyle = `rgba(${s},${s},${s},${alpha * rng.next()})`;
    g.fillRect(rng.next() * w, rng.next() * h, 1 + rng.next() * 2, 1 + rng.next() * 2);
  }
}

/** Wooden planks, running along u. */
export function planks(base: string, rng: Rng, rows = 8, herring = false) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rng.next() * w * 0.5;
      while (x < w) {
        const len = w * (0.25 + rng.next() * 0.35);
        const l = (rng.next() - 0.5) * 0.18;
        g.fillStyle = l > 0 ? `rgba(255,235,200,${l})` : `rgba(0,0,0,${-l})`;
        if (herring) {
          g.save();
          g.translate(x + len / 2, r * rh + rh / 2);
          g.rotate(r % 2 ? 0.6 : -0.6);
          g.fillRect(-len / 2, -rh / 2, len, rh);
          g.restore();
        } else g.fillRect(x, r * rh, len, rh);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x, r * rh, 1.5, rh);
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, r * rh, w, 1.5);
      // Grain.
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = `rgba(0,0,0,${0.05 + rng.next() * 0.08})`;
        g.beginPath();
        const y = r * rh + rng.next() * rh;
        g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + rng.range(-3, 3), w * 0.6, y + rng.range(-3, 3), w, y);
        g.stroke();
      }
    }
  };
}

/** A patterned pub carpet: a lattice of motifs on a deep ground. */
export function carpet(ground: string, line: string, motif: string, rng: Rng, style = 0) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    const n = 4;
    const s = w / n;
    g.lineWidth = 2;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const cx = i * s;
        const cy = j * s;
        g.strokeStyle = line;
        if (style === 0) {
          g.beginPath();
          g.moveTo(cx, cy - s / 2);
          g.lineTo(cx + s / 2, cy);
          g.lineTo(cx, cy + s / 2);
          g.lineTo(cx - s / 2, cy);
          g.closePath();
          g.stroke();
        } else {
          g.beginPath();
          g.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = motif;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + Math.PI / 4;
          g.beginPath();
          g.ellipse(
            cx + Math.cos(a) * s * 0.17,
            cy + Math.sin(a) * s * 0.17,
            s * 0.1,
            s * 0.04,
            a,
            0,
            Math.PI * 2,
          );
          g.fill();
        }
        g.beginPath();
        g.arc(cx + s / 2, cy + s / 2, s * 0.06, 0, Math.PI * 2);
        g.fill();
      }
    noise(g, w, h, 3000, 0.25, rng);
  };
}

/** Flat colour with a fleck: carpet tiles, painted block, concrete. */
export function fleck(base: string, rng: Rng, amount = 4000, grid = 0) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // Kept faint: strong speckle shimmers as the camera moves.
    noise(g, w, h, amount, 0.1, rng);
    noise(g, w, h, amount / 2, 0.045, rng, true);
    if (grid) {
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < grid; i++) {
        g.fillRect((i * w) / grid, 0, 2, h);
        g.fillRect(0, (i * h) / grid, w, 2);
      }
    }
  };
}

/** Wallpaper: stripes, or a damask-ish repeat. */
export function wallpaper(base: string, ink: string, damask: boolean) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.fillStyle = ink;
    if (!damask) {
      for (let i = 0; i < 8; i++) g.fillRect((i * w) / 8, 0, w / 24, h);
      return;
    }
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const cx = (i + 0.5 * (j % 2) + 0.25) * (w / 2);
        const cy = (j + 0.5) * (h / 2);
        g.beginPath();
        g.ellipse(cx, cy, w * 0.07, h * 0.16, 0, 0, Math.PI * 2);
        g.fill();
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(cx + s * w * 0.09, cy + h * 0.05, w * 0.05, h * 0.08, s * 0.6, 0, Math.PI * 2);
          g.fill();
        }
        g.fillRect(cx - 1, cy - h * 0.24, 2, h * 0.48);
      }
  };
}

/** Raised wood panels. */
export function panelling(base: string, cols = 2) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const pw = w / cols;
    for (let i = 0; i < cols; i++) {
      const x = i * pw + pw * 0.12;
      const y = h * 0.12;
      const iw = pw * 0.76;
      const ih = h * 0.76;
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x, y, iw, ih);
      g.fillStyle = 'rgba(255,230,190,0.08)';
      g.fillRect(x + 4, y + 4, iw - 8, ih - 8);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 3;
      g.strokeRect(x + 8, y + 8, iw - 16, ih - 16);
    }
  };
}

/** Checkerboard tiles. */
export function checker(a: string, b: string) {
  return (g: G, w: number, h: number) => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        g.fillStyle = (i + j) % 2 ? a : b;
        g.fillRect((i * w) / 4, (j * h) / 4, w / 4, h / 4);
      }
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 4; i++) {
      g.fillRect((i * w) / 4, 0, 1, h);
      g.fillRect(0, (i * h) / 4, w, 1);
    }
  };
}

/** Brick, for the palace walls. */
export function brick(base: string, mortar: string, rng: Rng) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, w, h);
    const rows = 8;
    const bh = h / rows;
    const bw = w / 4;
    for (let r = 0; r < rows; r++)
      for (let c = -1; c < 5; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0);
        const l = (rng.next() - 0.5) * 30;
        g.fillStyle = shade(base, l);
        g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
      }
  };
}

/** Vertical folds: stage drapes. */
export function drape(base: string) {
  return (g: G, w: number, h: number) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 8; i++) {
      grad.addColorStop(i / 8, i % 2 ? shade(base, -18) : shade(base, 12));
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  };
}

/** A plain sign: text on a ground, with an optional rule round it. */
export function sign(
  text: string,
  fg: string,
  bg: string,
  font = 'bold 72px Georgia, serif',
  border?: string,
) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = h * 0.05;
      g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
    }
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, text, w / 2, h / 2, w * 0.86);
  };
}

/** Neon: glowing script on black (drawn with a glow so it reads from across the room). */
export function neon(text: string, colour: string, font = 'italic bold 90px "Brush Script MT", cursive') {
  return (g: G, w: number, h: number) => {
    g.fillStyle = '#050505';
    g.fillRect(0, 0, w, h);
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = colour;
    for (const b of [30, 14, 4]) {
      g.shadowBlur = b;
      g.fillStyle = b === 4 ? '#ffffff' : colour;
      fitText(g, text, w / 2, h / 2, w * 0.9);
    }
  };
}

function fitText(g: G, text: string, x: number, y: number, max: number): void {
  const m = g.measureText(text).width;
  if (m > max) {
    g.save();
    g.translate(x, y);
    g.scale(max / m, 1);
    g.fillText(text, 0, 0);
    g.restore();
  } else g.fillText(text, x, y);
}

/** Bottles on glass shelves, lit from behind: the back bar. */
export function backBar(rng: Rng) {
  return (g: G, w: number, h: number) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3a2412');
    grad.addColorStop(1, '#1a0f07');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const shelves = 3;
    for (let s = 0; s < shelves; s++) {
      const base = ((s + 1) * h) / (shelves + 0.3);
      // Light along each shelf.
      const glow = g.createLinearGradient(0, base - h * 0.28, 0, base);
      glow.addColorStop(0, 'rgba(255,190,110,0)');
      glow.addColorStop(1, 'rgba(255,190,110,0.55)');
      g.fillStyle = glow;
      g.fillRect(0, base - h * 0.28, w, h * 0.28);
      let x = 6;
      while (x < w - 10) {
        const bw = 10 + rng.next() * 14;
        const bh = h * (0.14 + rng.next() * 0.1);
        const hue = [30, 45, 100, 15, 200, 0][rng.int(6)]!;
        g.fillStyle = `hsla(${hue},${50 + rng.next() * 40}%,${25 + rng.next() * 35}%,0.95)`;
        g.fillRect(x, base - bh, bw, bh);
        g.fillRect(x + bw * 0.35, base - bh - bh * 0.35, bw * 0.3, bh * 0.35);
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(x + 2, base - bh * 0.6, bw - 4, bh * 0.25);
        x += bw + 3 + rng.next() * 6;
      }
      g.fillStyle = 'rgba(220,240,255,0.6)';
      g.fillRect(0, base, w, 3);
    }
  };
}

/** Books on shelves. */
export function books(rng: Rng) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = '#2a1a0e';
    g.fillRect(0, 0, w, h);
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const top = (r * h) / rows + 6;
      const bottom = ((r + 1) * h) / rows - 4;
      let x = 4;
      while (x < w - 4) {
        const bw = 5 + rng.next() * 9;
        const bh = (bottom - top) * (0.7 + rng.next() * 0.3);
        const hue = [0, 20, 35, 120, 210, 260][rng.int(6)]!;
        g.fillStyle = `hsl(${hue},${30 + rng.next() * 30}%,${15 + rng.next() * 22}%)`;
        g.fillRect(x, bottom - bh, bw, bh);
        g.fillStyle = 'rgba(220,180,90,0.6)';
        g.fillRect(x + 1, bottom - bh + 4, bw - 2, 2);
        x += bw + 1;
      }
      g.fillStyle = '#4a2f18';
      g.fillRect(0, bottom, w, 6);
    }
  };
}

/** A portrait in oils (an imagined sitter). */
export function portrait(rng: Rng) {
  return (g: G, w: number, h: number) => {
    const bg = g.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h / 2, w);
    bg.addColorStop(0, `hsl(${30 + rng.next() * 30},30%,28%)`);
    bg.addColorStop(1, '#120c06');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // Coat.
    g.fillStyle = `hsl(${rng.next() * 360},25%,${10 + rng.next() * 12}%)`;
    g.beginPath();
    g.ellipse(w / 2, h * 0.98, w * 0.42, h * 0.38, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#e8e0d0';
    g.beginPath();
    g.moveTo(w * 0.44, h * 0.62);
    g.lineTo(w * 0.56, h * 0.62);
    g.lineTo(w / 2, h * 0.78);
    g.fill();
    // Face and hair.
    g.fillStyle = `hsl(25,${35 + rng.next() * 20}%,${45 + rng.next() * 25}%)`;
    g.beginPath();
    g.ellipse(w / 2, h * 0.44, w * 0.13, h * 0.13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ['#2a1c12', '#6b6159', '#c9c2b8', '#3a2414'][rng.int(4)]!;
    g.beginPath();
    g.ellipse(w / 2, h * 0.37, w * 0.14, h * 0.08, 0, Math.PI, 0);
    g.fill();
  };
}

/** A framed print or poster for a club wall. */
export function poster(title: string, sub: string, hue: number) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = `hsl(${hue},55%,22%)`;
    g.fillRect(0, 0, w, h);
    g.fillStyle = `hsl(${hue},70%,55%)`;
    g.beginPath();
    g.arc(w / 2, h * 0.45, w * 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f3ecd8';
    g.beginPath();
    g.arc(w * 0.42, h * 0.38, w * 0.08, 0, Math.PI * 2);
    g.fill();
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = display(w * 0.15);
    fitText(g, title, w / 2, h * 0.84, w * 0.9);
    g.font = body(w * 0.07, 500);
    fitText(g, sub, w / 2, h * 0.94, w * 0.9);
  };
}

/** A dartboard. */
export function dartboard() {
  return (g: G, w: number) => {
    const c = w / 2;
    g.fillStyle = '#111';
    g.fillRect(0, 0, w, w);
    const rings = [
      [1, '#111', '#111'],
      [0.78, '#c8231d', '#1d7a3a'],
      [0.72, '#111', '#efe2c0'],
      [0.48, '#c8231d', '#1d7a3a'],
      [0.42, '#111', '#efe2c0'],
    ] as const;
    for (const [r, a, b] of rings)
      for (let i = 0; i < 20; i++) {
        g.fillStyle = i % 2 ? a : b;
        g.beginPath();
        g.moveTo(c, c);
        g.arc(c, c, r * c * 0.95, ((i - 0.5) * Math.PI) / 10, ((i + 0.5) * Math.PI) / 10);
        g.fill();
      }
    g.fillStyle = '#1d7a3a';
    g.beginPath();
    g.arc(c, c, c * 0.09, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c8231d';
    g.beginPath();
    g.arc(c, c, c * 0.04, 0, Math.PI * 2);
    g.fill();
  };
}

/** An honours board: gold names and years on dark wood. */
export function honours(title: string, rng: Rng) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = '#2b170b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b8913e';
    g.lineWidth = 6;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#d8b25a';
    g.textAlign = 'center';
    g.font = `bold ${Math.round(h * 0.07)}px Georgia, serif`;
    fitText(g, title, w / 2, h * 0.12, w * 0.85);
    g.font = `${Math.round(h * 0.045)}px Georgia, serif`;
    const year = 1958 + rng.int(10);
    for (let i = 0; i < 14; i++) {
      const name = `${'ABCDEFGHJKLMNPRSTW'[rng.int(18)]}. ${SURNAMES[rng.int(SURNAMES.length)]}`;
      const col = i < 7 ? 0.27 : 0.73;
      fitText(g, `${year + i * 4}  ${name}`, w * col, h * (0.24 + (i % 7) * 0.105), w * 0.42);
    }
  };
}

/**
 * A score screen in the tour's broadcast style: a navy panel, the event over an accent bar, the two
 * players and their frames in yellow, the tour's name along the foot.
 */
export function scoreboard(event: string, rng: Rng, accent: string = BRAND.blue) {
  return (g: G, w: number, h: number) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, BRAND.navy);
    bg.addColorStop(1, BRAND.night);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, h * 0.2, w, h * 0.025);
    g.fillStyle = BRAND.ink;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = display(h * 0.13);
    fitText(g, event.toUpperCase(), w / 2, h * 0.11, w * 0.9);
    const a = SURNAMES[rng.int(SURNAMES.length)]!.toUpperCase();
    const b = SURNAMES[rng.int(SURNAMES.length)]!.toUpperCase();
    const rows = [
      [a, h * 0.42],
      [b, h * 0.66],
    ] as const;
    for (const [name, y] of rows) {
      g.fillStyle = alpha(BRAND.ink, 0.06);
      g.fillRect(w * 0.04, y - h * 0.1, w * 0.92, h * 0.2);
      g.fillStyle = BRAND.ink;
      g.textAlign = 'left';
      g.font = display(h * 0.15);
      fitText(g, name, w * 0.08, y, w * 0.6);
      g.fillStyle = BRAND.yellow;
      g.fillRect(w * 0.76, y - h * 0.1, w * 0.2, h * 0.2);
      g.fillStyle = BRAND.navyDeep;
      g.textAlign = 'center';
      g.font = display(h * 0.17, 800);
      g.fillText(String(rng.int(6)), w * 0.86, y + h * 0.01);
    }
    g.fillStyle = BRAND.muted;
    g.font = body(h * 0.06);
    g.fillText(WORDMARK, w / 2, h * 0.9);
  };
}

/**
 * An LED board: sponsor names bright on dark, between small accent marks. It keeps one slot for
 * every four heights of width, so a board is never stretched however long it is: draw it on a
 * canvas with the panel's proportions (`RoomBuilder.texFor`).
 */
export function ledBoard(rng: Rng, accent: string = BRAND.blue, clear = 0) {
  return (g: G, w: number, h: number) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, mix(BRAND.night, accent, 0.12));
    bg.addColorStop(1, BRAND.night);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, 0, w, Math.max(2, h * 0.05));
    const n = Math.max(1, Math.round(w / h / 4));
    const slot = w / n;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = display(h * 0.5);
    const start = rng.int(SPONSORS.length);
    for (let i = 0; i < n; i++) {
      // With `clear`, the middle of the board stays dark (it sits behind the far rail).
      if (clear && Math.abs((i + 0.5) / n - 0.5) < clear / 2) continue;
      const name = i % 3 === 2 ? WORDMARK : SPONSORS[(start + i) % SPONSORS.length]!;
      g.fillStyle = i % 3 === 2 ? accent : BRAND.ink;
      fitText(g, name, (i + 0.5) * slot, h * 0.54, slot * 0.78);
      g.fillStyle = alpha(accent, 0.8);
      g.fillRect((i + 1) * slot - h * 0.04, h * 0.38, h * 0.08, h * 0.32);
    }
  };
}

/**
 * A perimeter board: one line of text repeated along it, every `every` heights. With `clear`, the
 * middle share of it is left plain (a calm strip behind the far rail in the aim view).
 */
export function board(text: string, accent: string, clear = 0) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = BRAND.navyDeep;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, h * 0.9, w, h * 0.1);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = display(h * 0.46);
    const tw = Math.min(g.measureText(text).width, h * 9);
    const slot = tw + h * 2.5;
    const n = Math.max(1, Math.floor(w / slot));
    const gap = (w - n * slot) / n;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (slot + gap);
      if (clear && Math.abs(x / w - 0.5) < clear / 2 + (slot / w) * 0.5) continue;
      g.fillStyle = BRAND.ink;
      fitText(g, text, x, h * 0.46, h * 9);
    }
  };
}

/**
 * A wall above the seats in the dark rooms: black, with a soft glow of the accent where the stands
 * meet the wall (at `at`, 0 = floor, 1 = top), fading out above. Reads as haze in the lights.
 */
export function haze(accent: string, at: number, base: string = '#05060a') {
  return (g: G, w: number, h: number) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const y = h * (1 - at);
    const grad = g.createLinearGradient(0, 0, 0, h);
    const stop = (t: number) => Math.min(1, Math.max(0, t));
    grad.addColorStop(0, alpha(BRAND.night, 0));
    grad.addColorStop(stop((y - h * 0.35) / h), alpha(BRAND.navy, 0.35));
    grad.addColorStop(stop(y / h), alpha(accent, 0.38));
    grad.addColorStop(stop((y + h * 0.06) / h), alpha(BRAND.night, 0));
    grad.addColorStop(1, alpha(BRAND.night, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  };
}

/**
 * The floor round the table in a tour room: near-black with a fine accent border, so the cloth
 * stands out, and the tour's name faint at both ends for the overhead shots. `w` × `h` pixels
 * covering `wm` × `hm` metres.
 */
export function stageFloor(accent: string, wm: number, rng: Rng, base = '#0c0e13') {
  return (g: G, w: number, h: number) => {
    const px = w / wm;
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, 2500, 0.06, rng, true);
    const inset = 0.35 * px;
    g.strokeStyle = alpha(accent, 0.75);
    g.lineWidth = Math.max(2, 0.04 * px);
    g.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    g.strokeStyle = alpha(BRAND.ink, 0.1);
    g.lineWidth = Math.max(1, 0.015 * px);
    g.strokeRect(inset + 0.12 * px, inset + 0.12 * px, w - 2 * inset - 0.24 * px, h - 2 * inset - 0.24 * px);
    g.fillStyle = alpha(BRAND.ink, 0.07);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = display(0.42 * px);
    for (const s of [-1, 1]) {
      g.save();
      g.translate(w / 2 + s * (w / 2 - inset - 0.55 * px), h / 2);
      g.rotate(s * Math.PI * 0.5);
      fitText(g, WORDMARK, 0, 0, Math.min(h - 2 * inset - px, 5 * px));
      g.restore();
    }
  };
}

/**
 * The backdrop at each end of a table in the tour hall: black drape folds under a navy band with
 * the tour's name on the left and the table's number on the right, an accent rule between them
 * (the middle stays plain: it is behind the far rail in the aim view).
 */
export function backdrop(accent: string, left: string, right: string) {
  return (g: G, w: number, h: number) => {
    drape('#101116')(g, w, h);
    const band = h * 0.2;
    g.fillStyle = BRAND.navyDeep;
    g.fillRect(0, 0, w, band);
    g.fillStyle = accent;
    g.fillRect(0, band, w, Math.max(2, h * 0.012));
    g.textBaseline = 'middle';
    g.font = display(band * 0.5);
    g.fillStyle = BRAND.ink;
    g.textAlign = 'left';
    fitText(g, left.toUpperCase(), band * 0.4, band * 0.52, w * 0.3);
    g.fillStyle = accent;
    g.textAlign = 'right';
    fitText(g, right.toUpperCase(), w - band * 0.4, band * 0.52, w * 0.3);
  };
}

/** A plate for the corner columns of a tour room: the event over the tour's name, an accent rule. */
export function towerPanel(accent: string, event: string) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = BRAND.navyDeep;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, h * 0.94, w, h * 0.06);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = BRAND.ink;
    g.font = display(h * 0.2);
    const words = event.toUpperCase().split(' ');
    const half = Math.ceil(words.length / 2);
    const lines =
      words.length > 2 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [words.join(' ')];
    lines.forEach((l, k) => fitText(g, l, w / 2, h * (lines.length > 1 ? 0.3 + k * 0.24 : 0.42), w * 0.84));
    g.fillStyle = accent;
    g.font = display(h * 0.11);
    fitText(g, WORDMARK, w / 2, h * 0.8, w * 0.84);
  };
}

/** A window at night: panes, a little light from the street. */
export function nightWindow(cols: number, rows: number, sky: string, glow: string, leaded = false) {
  return (g: G, w: number, h: number) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, sky);
    grad.addColorStop(1, glow);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1a120a';
    g.lineWidth = Math.max(4, w * 0.03);
    g.strokeRect(0, 0, w, h);
    for (let i = 1; i < cols; i++) {
      g.beginPath();
      g.moveTo((i * w) / cols, 0);
      g.lineTo((i * w) / cols, h);
      g.stroke();
    }
    for (let j = 1; j < rows; j++) {
      g.beginPath();
      g.moveTo(0, (j * h) / rows);
      g.lineTo(w, (j * h) / rows);
      g.stroke();
    }
    if (leaded) {
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(20,14,8,0.8)';
      for (let x = -h; x < w; x += 18) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + h, h);
        g.moveTo(x + h, 0);
        g.lineTo(x, h);
        g.stroke();
      }
    }
  };
}

/** Stained glass: a rose window. */
export function rose(rng: Rng) {
  return (g: G, w: number) => {
    const c = w / 2;
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, w);
    const colours = ['#2c4fd6', '#d63a2c', '#e6b422', '#2ca05a', '#8a3cd6', '#1fb4c9'];
    for (let ring = 4; ring >= 1; ring--) {
      const n = ring * 8;
      for (let i = 0; i < n; i++) {
        g.fillStyle = colours[rng.int(colours.length)]!;
        g.beginPath();
        g.moveTo(c, c);
        g.arc(c, c, (ring / 4) * c * 0.96, (i / n) * Math.PI * 2, ((i + 0.85) / n) * Math.PI * 2);
        g.fill();
      }
    }
    g.strokeStyle = '#120c06';
    g.lineWidth = 5;
    for (let ring = 1; ring <= 4; ring++) {
      g.beginPath();
      g.arc(c, c, (ring / 4) * c * 0.96, 0, Math.PI * 2);
      g.stroke();
    }
  };
}

/** The court lines of a sports hall floor, on maple. */
export function court(rng: Rng) {
  return (g: G, w: number, h: number) => {
    planks('#c89a62', rng, 24)(g, w, h);
    g.lineWidth = 5;
    // Basketball (red), badminton (yellow), volleyball (blue).
    g.strokeStyle = 'rgba(190,40,40,0.9)';
    g.strokeRect(w * 0.04, h * 0.06, w * 0.92, h * 0.88);
    g.beginPath();
    g.moveTo(w / 2, h * 0.06);
    g.lineTo(w / 2, h * 0.94);
    g.stroke();
    g.beginPath();
    g.arc(w / 2, h / 2, h * 0.12, 0, Math.PI * 2);
    g.stroke();
    for (const s of [0, 1]) {
      const x = s ? w * 0.96 : w * 0.04;
      g.beginPath();
      g.arc(x, h / 2, h * 0.36, s ? Math.PI / 2 : -Math.PI / 2, s ? (3 * Math.PI) / 2 : Math.PI / 2);
      g.stroke();
    }
    g.strokeStyle = 'rgba(230,190,40,0.85)';
    g.lineWidth = 3;
    for (const x of [0.12, 0.62]) g.strokeRect(w * x, h * 0.2, w * 0.26, h * 0.6);
    g.strokeStyle = 'rgba(40,90,200,0.85)';
    g.strokeRect(w * 0.2, h * 0.14, w * 0.6, h * 0.72);
  };
}

/**
 * A big screen in the tour's style: the event in the top half over an accent rule, the venue
 * under it, and a quiet foot (the part seen over the far rail from the aim view).
 */
export function screen(title: string, sub: string, accent: string = BRAND.blue) {
  return (g: G, w: number, h: number) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, mix(BRAND.navy, accent, 0.25));
    grad.addColorStop(0.55, BRAND.navy);
    grad.addColorStop(1, BRAND.night);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = alpha(accent, 0.25);
    g.lineWidth = Math.max(1, h * 0.006);
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.arc(w * 0.88, h * 1.25, h * (0.35 + i * 0.11), Math.PI, Math.PI * 1.55);
      g.stroke();
    }
    g.fillStyle = BRAND.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = display(h * 0.22);
    fitText(g, title.toUpperCase(), w / 2, h * 0.27, w * 0.86);
    g.fillStyle = accent;
    g.fillRect(w * 0.4, h * 0.42, w * 0.2, Math.max(2, h * 0.015));
    if (sub) {
      g.fillStyle = BRAND.muted;
      g.font = body(h * 0.08);
      fitText(g, sub.toUpperCase(), w / 2, h * 0.52, w * 0.86);
    }
    g.fillStyle = alpha(BRAND.ink, 0.35);
    g.font = display(h * 0.06);
    g.fillText(WORDMARK, w / 2, h * 0.86);
  };
}

/** A billiards marker board / snooker scoreboard: wood, two rows of pegs. */
export function markerBoard() {
  return (g: G, w: number, h: number) => {
    g.fillStyle = '#5a3418';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9dfc4';
    for (let r = 0; r < 2; r++) {
      g.fillRect(w * 0.06, h * (0.22 + r * 0.42), w * 0.88, h * 0.2);
      g.fillStyle = '#2b1a0c';
      for (let i = 0; i <= 30; i++)
        g.fillRect(w * (0.07 + (i / 30) * 0.86), h * (0.24 + r * 0.42), 1.5, h * 0.06);
      g.fillStyle = '#c42a1c';
      g.beginPath();
      g.arc(w * (0.15 + r * 0.3), h * (0.32 + r * 0.42), h * 0.05, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#e9dfc4';
    }
  };
}

/** A coal fire: embers and a few flames in the dark of the grate. */
export function fire(rng: Rng) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = '#0a0503';
    g.fillRect(0, 0, w, h);
    const embers = g.createLinearGradient(0, h, 0, h * 0.55);
    embers.addColorStop(0, '#ff5a10');
    embers.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = embers;
    g.fillRect(0, h * 0.55, w, h * 0.45);
    for (let i = 0; i < 14; i++) {
      const x = w * (0.1 + rng.next() * 0.8);
      const fh = h * (0.35 + rng.next() * 0.5);
      const fw = w * (0.05 + rng.next() * 0.07);
      const grad = g.createLinearGradient(0, h, 0, h - fh);
      grad.addColorStop(0, 'rgba(255,230,140,0.95)');
      grad.addColorStop(0.4, 'rgba(255,140,30,0.8)');
      grad.addColorStop(1, 'rgba(200,40,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x - fw, h);
      g.quadraticCurveTo(x - fw * 0.6, h - fh * 0.6, x + rng.range(-fw, fw) * 0.5, h - fh);
      g.quadraticCurveTo(x + fw * 0.6, h - fh * 0.6, x + fw, h);
      g.fill();
    }
    for (let i = 0; i < 8; i++) {
      g.fillStyle = '#1a0c06';
      g.beginPath();
      g.ellipse(w * (0.1 + i * 0.11), h * 0.92, w * 0.07, h * 0.08, 0, 0, Math.PI * 2);
      g.fill();
    }
  };
}

/**
 * A gilded balcony front, as in an old theatre: a dark ground with gold mouldings framing a row of
 * panels, one per one-and-a-half heights of width (draw it at the front's proportions).
 */
export function gilt(ground: string, gold: string) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    g.fillStyle = gold;
    g.fillRect(0, 0, w, h * 0.1);
    g.fillRect(0, h * 0.9, w, h * 0.1);
    g.fillStyle = shade(gold, -50);
    g.fillRect(0, h * 0.1, w, h * 0.03);
    g.fillRect(0, h * 0.87, w, h * 0.03);
    const n = Math.max(1, Math.round(w / (h * 1.5)));
    const pw = w / n;
    for (let i = 0; i < n; i++) {
      const x = i * pw;
      g.strokeStyle = gold;
      g.lineWidth = Math.max(2, h * 0.04);
      g.strokeRect(x + pw * 0.1, h * 0.24, pw * 0.8, h * 0.52);
      // A cartouche in the middle of each panel.
      g.beginPath();
      g.ellipse(x + pw / 2, h / 2, pw * 0.12, h * 0.14, 0, 0, Math.PI * 2);
      g.fillStyle = shade(gold, -20);
      g.fill();
      g.fillStyle = gold;
      g.fillRect(x - h * 0.03, h * 0.13, h * 0.06, h * 0.74);
    }
  };
}

/**
 * A signwritten board: gold letters on painted wood between two fine rules, the text repeated
 * along it. With `clear`, the middle share stays plain (it sits behind the far rail).
 */
export function signwritten(text: string, ground: string, ink: string, clear = 0) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    noise(g, w, h, Math.round((w * h) / 60), 0.05, new Rng(7), true);
    g.fillStyle = ink;
    g.fillRect(0, h * 0.1, w, Math.max(1, h * 0.025));
    g.fillRect(0, h * 0.875, w, Math.max(1, h * 0.025));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.round(h * 0.4)}px Georgia, "Times New Roman", serif`;
    const tw = Math.min(g.measureText(text).width, h * 10);
    const slot = tw + h * 3;
    const n = Math.max(1, Math.floor(w / slot));
    const gap = (w - n * slot) / n;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (slot + gap);
      if (clear && Math.abs(x / w - 0.5) < clear / 2 + (slot / w) * 0.5) continue;
      g.fillStyle = ink;
      fitText(g, text, x, h * 0.52, h * 10);
      g.beginPath();
      g.arc(x + (slot + gap) / 2, h * 0.5, h * 0.05, 0, Math.PI * 2);
      g.fill();
    }
  };
}

/**
 * A far-off crowd, as one picture: rows of seated people (a head over a body) on their seats, a
 * few phone lights among them. For the upper tier of a big bowl, where boxes for each one would
 * cost too much to draw and are too small to see.
 */
export function crowdRows(seat: string, rng: Rng, rows: number, fill = 0.85, phones = 0.04) {
  return (g: G, w: number, h: number) => {
    const rh = h / rows;
    g.fillStyle = shade(seat, -18);
    g.fillRect(0, 0, w, h);
    const per = Math.round(w / (rh * 0.62));
    const sw = w / per;
    const skin = ['#d8b090', '#b88660', '#8d5a3b', '#5c3a24', '#e8c8a8'];
    const tops = [
      '#2a2d36',
      '#3a3f4a',
      '#5a2a2a',
      '#23324a',
      '#6a6a6a',
      '#7a1f1f',
      '#1f4a7a',
      '#c8c2b4',
      '#2a4a2a',
      '#6a4a8a',
    ];
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      g.fillStyle = seat;
      g.fillRect(0, y + rh * 0.55, w, rh * 0.3);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, y + rh * 0.86, w, rh * 0.14);
      for (let i = 0; i < per; i++) {
        if (rng.next() > fill) continue;
        const x = i * sw + sw * (0.15 + rng.next() * 0.1);
        g.fillStyle = tops[rng.int(tops.length)]!;
        g.fillRect(x, y + rh * 0.38, sw * 0.62, rh * 0.42);
        g.fillStyle = skin[rng.int(skin.length)]!;
        g.fillRect(x + sw * 0.14, y + rh * 0.12, sw * 0.34, rh * 0.28);
        if (rng.next() < phones) {
          g.fillStyle = '#e8f0ff';
          g.fillRect(x + sw * 0.4, y + rh * 0.3, sw * 0.14, rh * 0.18);
        }
      }
    }
  };
}

/**
 * A beam of light through haze: soft at its edges, a little brighter at the lamp (the bottom of the
 * canvas, which is the start of the quad), fading out where it lands.
 */
export function beam() {
  return (g: G, w: number, h: number) => {
    for (let y = 0; y < h; y++) {
      const along = y / h; // 0 at the far end, 1 at the lamp
      // Even along most of its length, a little brighter at the lamp, soft where it lands.
      const a = (0.2 + 0.18 * along * along) * Math.min(1, along / 0.12);
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, `rgba(255,255,255,${a})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, y, w, 1);
    }
  };
}

/** A station clock: a white face with black numerals and hands, in a gilt ring. */
export function clockFace(hour: number, minute: number) {
  return (g: G, w: number, h: number) => {
    const r = Math.min(w, h) / 2;
    g.fillStyle = '#b8913e';
    g.beginPath();
    g.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2ecdc';
    g.beginPath();
    g.arc(w / 2, h / 2, r * 0.88, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a1a1a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.round(r * 0.2)}px Georgia, serif`;
    const roman = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(roman[i]!, w / 2 + Math.cos(a) * r * 0.7, h / 2 + Math.sin(a) * r * 0.7);
    }
    const hand = (a: number, len: number, wid: number) => {
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(a);
      g.fillRect(-wid / 2, -len, wid, len + wid);
      g.restore();
    };
    hand(((hour % 12) + minute / 60) * (Math.PI / 6), r * 0.45, r * 0.06);
    hand(minute * (Math.PI / 30), r * 0.65, r * 0.04);
  };
}

/** Glazed metro tiles: small bricks of glaze in a running bond, thin grout. */
export function metroTiles(glaze: string, grout: string, rng: Rng) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = grout;
    g.fillRect(0, 0, w, h);
    const rows = 8;
    const th = h / rows;
    const tw = w / 4;
    for (let r = 0; r < rows; r++)
      for (let c = -1; c < 5; c++) {
        const x = c * tw + (r % 2 ? tw / 2 : 0);
        g.fillStyle = shade(glaze, (rng.next() - 0.5) * 10);
        g.fillRect(x + 1.5, r * th + 1.5, tw - 3, th - 3);
        // The glaze catching the light along the top of each tile.
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(x + 3, r * th + 2.5, tw - 6, th * 0.15);
      }
  };
}

/**
 * An old mirror: what it shows only hinted at (warm lamps, dark shapes), foxed at the edges, a
 * soft diagonal sheen across it.
 */
export function mirror(rng: Rng) {
  return (g: G, w: number, h: number) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#4a4034');
    bg.addColorStop(0.6, '#2a241e');
    bg.addColorStop(1, '#1c1814');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = w * (0.15 + rng.next() * 0.7);
      const y = h * (0.15 + rng.next() * 0.3);
      const r = Math.min(w, h) * (0.05 + rng.next() * 0.06);
      const glow = g.createRadialGradient(x, y, 0, x, y, r * 3);
      glow.addColorStop(0, 'rgba(255,220,160,0.7)');
      glow.addColorStop(1, 'rgba(255,220,160,0)');
      g.fillStyle = glow;
      g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(10,8,6,${0.3 + rng.next() * 0.3})`;
      const x = rng.next() * w;
      g.fillRect(x, h * (0.55 + rng.next() * 0.1), w * 0.06, h * 0.45);
    }
    const sheen = g.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0.3, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(0.6, 'rgba(255,255,255,0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, h);
    const fox = g.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.3,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.7,
    );
    fox.addColorStop(0, 'rgba(0,0,0,0)');
    fox.addColorStop(1, 'rgba(30,20,10,0.6)');
    g.fillStyle = fox;
    g.fillRect(0, 0, w, h);
  };
}

/** A roller shutter door: horizontal slats, a little grime towards the bottom. */
export function shutter(base: string) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n;
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(0, y, w, h / n / 4);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(0, y + h / n / 4, w, h / n / 6);
    }
    const grime = g.createLinearGradient(0, h * 0.6, 0, h);
    grime.addColorStop(0, 'rgba(20,15,10,0)');
    grime.addColorStop(1, 'rgba(20,15,10,0.4)');
    g.fillStyle = grime;
    g.fillRect(0, 0, w, h);
  };
}

/** A vending machine's front: a lit window of rows of cans and snacks, a coin panel on the right. */
export function vending(rng: Rng) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = '#b8261e';
    g.fillRect(0, 0, w, h);
    const ww = w * 0.7;
    g.fillStyle = '#e8eef4';
    g.fillRect(w * 0.06, h * 0.06, ww, h * 0.72);
    const rows = 6;
    const cols = 5;
    const cans = ['#d02020', '#2050c0', '#20a050', '#f0c020', '#f08020', '#6a2a9a', '#e8e8e8'];
    for (let r = 0; r < rows; r++) {
      const y = h * 0.08 + (r * h * 0.7) / rows;
      g.fillStyle = '#8a9098';
      g.fillRect(w * 0.06, y + (h * 0.7) / rows - 3, ww, 3);
      for (let c = 0; c < cols; c++) {
        g.fillStyle = cans[rng.int(cans.length)]!;
        const x = w * 0.09 + (c * ww * 0.94) / cols;
        g.fillRect(x, y + 4, (ww / cols) * 0.7, (h * 0.7) / rows - 9);
      }
    }
    g.fillStyle = '#1a1a1a';
    g.fillRect(w * 0.8, h * 0.2, w * 0.14, h * 0.3);
    g.fillStyle = '#50e070';
    g.fillRect(w * 0.82, h * 0.23, w * 0.1, h * 0.04);
    g.fillStyle = '#1a1a1a';
    g.fillRect(w * 0.1, h * 0.84, w * 0.6, h * 0.1);
  };
}

/** Lightens (+) or darkens (−) a hex colour by `d` (0–255 scale). */
export function shade(hex: string, d: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.max(0, Math.min(255, ((n >> s) & 255) + d));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
