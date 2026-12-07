/**
 * The games whose rules Old Joe has already explained on this device. Kept outside the career, so
 * a second career (or a career after free play) doesn't get the beginner's lecture again.
 */

const KEY = 'cuesports.primers';

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Has the game's rules primer been shown here before? */
export const primerSeen = (game: string): boolean => load().includes(game);

export function markPrimerSeen(game: string): void {
  const seen = load();
  if (seen.includes(game)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen, game]));
  } catch {
    // Shown again next time, then.
  }
}

const JOE_KEY = 'cuesports.joeMet';

/** Old Joe has introduced himself on this device (in any career). */
export function joeMet(): boolean {
  try {
    return localStorage.getItem(JOE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markJoeMet(): void {
  try {
    localStorage.setItem(JOE_KEY, '1');
  } catch {
    // Not kept.
  }
}
