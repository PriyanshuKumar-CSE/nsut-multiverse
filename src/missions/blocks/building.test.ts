import { describe, expect, it } from 'vitest';
import { DESK, INTERIORS } from './interior';
import { STAGES } from './logic';
import { HIDING_ROOMS, contains, distance, inFrontOf, isOpen, type Point } from './map';
import { WALLS } from './walls';

/** Whether two lines cross. */
function cross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

describe('the walls', () => {
  it('leave a gap at every door the player can use', () => {
    for (const { id, door } of HIDING_ROOMS) {
      const inside = { x: door.x - door.out.x * 8, y: door.y - door.out.y * 8 };
      const outside = { x: door.x + door.out.x * 8, y: door.y + door.out.y * 8 };
      expect(WALLS.filter(({ from, to }) => cross(inside, outside, from, to)), id).toEqual([]);
    }
  });

  it('never stand in the way of a patrol', () => {
    for (const { patrols } of Object.values(STAGES)) {
      for (const route of patrols) {
        route.slice(1).forEach((spot, index) => {
          expect(WALLS.filter(({ from, to }) => cross(route[index]!, spot, from, to))).toEqual([]);
        });
      }
    }
  });

  it('stand wherever the player cannot walk', () => {
    // A wall drawn across a corridor would look like a dead end.
    for (const { from, to } of WALLS) {
      const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      const isInTheOpen = [-6, 6].every((away) => isOpen(1, middle.x + away, middle.y) && isOpen(1, middle.x, middle.y + away));
      expect(isInTheOpen, JSON.stringify({ from, to })).toBe(false);
    }
  });
});

describe('the rooms', () => {
  it.each([...INTERIORS.values()].map((interior) => [interior.room.id, interior] as const))('%s has somewhere to hide', (_, { room, seat, teacher, desks }) => {
    expect(contains(room.shape, seat.x, seat.y)).toBe(true);
    expect(distance(seat, inFrontOf(room))).toBeLessThan(60);
    if (room.kind !== 'wc') expect(contains(room.shape, teacher!.x, teacher!.y)).toBe(true);
    for (const desk of desks) {
      expect(contains(room.shape, desk.x, desk.y)).toBe(true);
      expect(distance(desk, seat)).toBeGreaterThan(DESK.half * 2);
    }
  });
});
