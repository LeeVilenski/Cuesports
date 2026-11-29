import { careerEvent, venueOf } from './career';
import { isRoomId, ROOMS, type RoomId } from './rooms';

/**
 * Which rooms can be chosen for free play (matches set up from Play). Practice can use any room;
 * a match only one you have played in, in the career. The pool club is open from the start.
 *
 * Kept apart from the career save, so a new career doesn't lock the rooms again.
 */

const KEY = 'cuesports.rooms';
const CAREER_KEY = 'cuesports.career';

/** Open for free play before any career match. */
export const FREE_PLAY_START: RoomId[] = ['club'];

interface Saved {
  unlocked: RoomId[];
  /** The career save has been read once for rooms played before unlocks existed. */
  backfilled?: boolean;
}

function read(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Partial<Saved>) : {};
    return { unlocked: (s.unlocked ?? []).filter(isRoomId), backfilled: !!s.backfilled };
  } catch {
    return { unlocked: [] };
  }
}

function write(s: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Not kept; fine for this session.
  }
}

/** The rooms of every event in a career save (entered or finished). */
export function roomsPlayedIn(rawCareer: string | null): RoomId[] {
  if (!rawCareer) return [];
  try {
    const c = JSON.parse(rawCareer) as {
      best?: Record<string, number>;
      log?: { event: string }[];
      run?: { event: string } | null;
    };
    const ids = new Set([...Object.keys(c.best ?? {}), ...(c.log ?? []).map((l) => l.event)]);
    if (c.run?.event) ids.add(c.run.event);
    const rooms = new Set<RoomId>();
    for (const id of ids) {
      const e = careerEvent(id);
      if (e) rooms.add(venueOf(e).room);
    }
    return [...rooms];
  } catch {
    return [];
  }
}

/** The rooms open for free play, in the order of the room list. */
export function freePlayRooms(): RoomId[] {
  let s = read();
  if (!s.backfilled) {
    let career: string | null = null;
    try {
      career = localStorage.getItem(CAREER_KEY);
    } catch {
      // No storage: nothing to read.
    }
    s = { unlocked: [...new Set([...s.unlocked, ...roomsPlayedIn(career)])], backfilled: true };
    write(s);
  }
  const open = new Set<RoomId>([...FREE_PLAY_START, ...s.unlocked]);
  return ROOMS.map((r) => r.id).filter((id) => open.has(id));
}

export const isFreePlayRoom = (id: RoomId): boolean => freePlayRooms().includes(id);

/** Opens a room for free play. True if it wasn't open before. */
export function unlockRoom(id: RoomId): boolean {
  if (isFreePlayRoom(id)) return false;
  const s = read();
  write({ unlocked: [...s.unlocked, id], backfilled: true });
  return true;
}
