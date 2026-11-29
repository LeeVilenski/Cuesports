import { beforeEach, describe, expect, it } from 'vitest';
import { EVENTS } from './career';
import { FREE_PLAY_START, freePlayRooms, isFreePlayRoom, roomsPlayedIn, unlockRoom } from './room-unlocks';
import { tourEvent } from './tour-events';

/** A localStorage for the tests (they run in Node). */
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe('free-play rooms', () => {
  beforeEach(() => {
    globalThis.localStorage = memoryStorage();
  });

  it('opens only the pool club before any career match', () => {
    expect(freePlayRooms()).toEqual(FREE_PLAY_START);
    expect(isFreePlayRoom('arena')).toBe(false);
  });

  it('opens a room once, when the career first plays there', () => {
    expect(unlockRoom('palace')).toBe(true);
    expect(unlockRoom('palace')).toBe(false);
    expect(isFreePlayRoom('palace')).toBe(true);
    // In the room list's order, not the order they were opened.
    unlockRoom('pub');
    expect(freePlayRooms()).toEqual(['pub', 'club', 'palace']);
  });

  it('opens the rooms of a career played before unlocks existed', () => {
    const lion = EVENTS.find((e) => e.venue === 'red-lion')!;
    const challenge = tourEvent('snooker', 1, 1, 'challenge');
    localStorage.setItem(
      'cuesports.career',
      JSON.stringify({ best: { [lion.id]: 1 }, log: [{ event: challenge.id }], run: null }),
    );
    expect(freePlayRooms()).toEqual(['pub', 'club', 'tourhall']);
  });

  it('reads the rooms of a career save, ignoring what it cannot place', () => {
    expect(roomsPlayedIn(null)).toEqual([]);
    expect(roomsPlayedIn('not json')).toEqual([]);
    expect(roomsPlayedIn(JSON.stringify({ best: { 'no-such-event': 2 } }))).toEqual([]);
    const arena = EVENTS.find((e) => e.venue === 'northgate')!;
    expect(roomsPlayedIn(JSON.stringify({ run: { event: arena.id } }))).toEqual(['arena']);
  });
});
