import { describe, expect, it } from 'vitest';
import { AFTER_STAIRS, CHAI, CLERK, DEMO_START, ENTRANCE, ROOMS, ROUND_PLACES, STAIRS, fits, isOnStairs, pathTo, walkingDistance } from './map';

describe('the office', () => {
  it('has room to stand at every place that matters', () => {
    for (const place of [ENTRANCE, CLERK, CHAI, DEMO_START, ...Object.values(ROUND_PLACES).map(({ stand }) => stand)]) {
      expect(fits(place.floor, place), JSON.stringify(place)).toBe(true);
    }
    for (const floor of [0, 1] as const) expect(fits(floor, AFTER_STAIRS)).toBe(true);
  });

  it('lets the player reach all of them', () => {
    for (const place of [ENTRANCE, DEMO_START, ...Object.values(ROUND_PLACES).map(({ stand }) => stand)]) {
      expect(walkingDistance({ floor: 0, ...AFTER_STAIRS }, place)).toBeLessThan(2500);
    }
    for (const place of [CLERK, CHAI]) expect(walkingDistance({ floor: 1, ...AFTER_STAIRS }, place)).toBeLessThan(2500);
  });

  it('has a way into every room with a door', () => {
    for (const { door, floor, sign } of ROOMS) {
      if (door) expect(walkingDistance({ floor, ...AFTER_STAIRS }, door), sign).toBeLessThan(2500);
    }
  });

  it('only lets people onto the stairs from the front, and puts them back in front', () => {
    expect(isOnStairs({ x: (STAIRS.left + STAIRS.right) / 2, y: STAIRS.bottom })).toBe(true);
    expect(isOnStairs(AFTER_STAIRS)).toBe(false);
    expect(fits(0, { x: STAIRS.left - 2, y: STAIRS.bottom - 20 })).toBe(false);
  });

  it('never leads over the stairs to somewhere on the same floor', () => {
    for (const place of [ROUND_PLACES[1].stand, ROUND_PLACES[2].stand]) {
      const path = pathTo({ floor: 0, ...AFTER_STAIRS }, place, 200);
      expect(path.at(-1)).toEqual(place);
      expect(path.filter(isOnStairs)).toEqual([]);
    }
  });

  it('never leads through a wall, from anywhere the player can get to', () => {
    for (const floor of [0, 1] as const) {
      const goal = floor === 0 ? ROUND_PLACES[3].stand : CLERK;
      const seen = new Set<string>();
      const waiting: [number, number][] = [[AFTER_STAIRS.x, AFTER_STAIRS.y]];
      for (let next = waiting.pop(); next; next = waiting.pop()) {
        const [x, y] = next;
        if (seen.has(`${x}:${y}`) || !fits(floor, { x, y }) || isOnStairs({ x, y })) continue;
        seen.add(`${x}:${y}`);
        waiting.push([x + 10, y], [x - 10, y], [x, y + 10], [x, y - 10]);
        const [first] = pathTo({ floor, x, y }, goal, 1);
        expect(first, `${floor} ${x} ${y}`).toBeDefined();
        // Halfway there is still inside the same room, or in a doorway.
        const middle = { x: (x + first!.x) / 2, y: (y + first!.y) / 2 };
        expect(fits(floor, middle, { wide: 1, deep: 1 }), `${floor} ${x} ${y}`).toBe(true);
      }
    }
  });

  it('leads to the stairs when the goal is on the other floor', () => {
    const path = pathTo(ENTRANCE, CLERK, 200);
    expect(path.length).toBeGreaterThan(20);
    for (const spot of path) expect(fits(0, spot)).toBe(true);
    expect(path.at(-1)!.x).toBe(AFTER_STAIRS.x);
  });
});
