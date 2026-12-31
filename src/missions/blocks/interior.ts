// What stands inside each room, and where the player sits. No Phaser here, so it can be tested.

import { HIDING_ROOMS, contains, distance, type HidingRoom, type Point, type Shape } from './map';

export interface Desk extends Point {
  /** Whether a student is sitting here. */
  readonly isTaken: boolean;
}

export interface Interior {
  readonly room: HidingRoom;
  /** Points into the room from the door, and is 1 long. */
  readonly inwards: Point;
  readonly desks: readonly Desk[];
  /** Where the player hides: the back bench, beside the door. */
  readonly seat: Point;
  readonly teacher?: Point;
}

/** Half a desk, along the row and front to back. */
export const DESK = { half: 6.5, deep: 3.2 } as const;
const ROW = 17;
const FIRST_ROW = 15;
const BESIDE = 16.5;
const TEACHER_SPACE = 17;

/** How far this spot is from the nearest wall of the room it is in. */
function roomAround(shape: Shape, { x, y }: Point): number {
  if (!contains(shape, x, y)) return 0;
  return Math.min(
    ...shape.map((from, index) => {
      const to = shape[(index + 1) % shape.length]!;
      const length = distance(from, to) || 1;
      const along = Math.max(0, Math.min(length, ((x - from.x) * (to.x - from.x) + (y - from.y) * (to.y - from.y)) / length));
      return Math.hypot(from.x + ((to.x - from.x) * along) / length - x, from.y + ((to.y - from.y) * along) / length - y);
    }),
  );
}

function furnish(room: HidingRoom, index: number): Interior {
  const { door, shape } = room;
  const inwards = { x: -door.out.x, y: -door.out.y };
  /** `side` is along the wall with the door, and `deep` is into the room. */
  const spotAt = (side: number, deep: number): Point => ({
    x: door.x + inwards.x * deep - inwards.y * side,
    y: door.y + inwards.y * deep + inwards.x * side,
  });
  if (room.kind === 'wc') return { room, inwards, desks: [], seat: spotAt(0, 13) };

  let deepest = FIRST_ROW;
  while (roomAround(shape, spotAt(0, deepest + 2)) > 8) deepest += 2;
  const teacher = spotAt(0, deepest);

  const seats: Point[] = [];
  for (let deep = FIRST_ROW; deep < deepest - TEACHER_SPACE + 4; deep += ROW) {
    for (let side = -5; side <= 5; side++) {
      const spot = spotAt(side * BESIDE, deep);
      if (roomAround(shape, spot) > DESK.half + 3.5) seats.push(spot);
    }
  }
  const [seat = spotAt(0, FIRST_ROW), ...others] = seats.sort((a, b) => distance(a, door) - distance(b, door));
  return {
    room,
    inwards,
    seat,
    teacher,
    desks: others.map((spot, number) => ({ ...spot, isTaken: (number * 7 + index * 5) % 10 < 7 })),
  };
}

export const INTERIORS: ReadonlyMap<string, Interior> = new Map(
  HIDING_ROOMS.map((room, index) => [room.id, furnish(room, index)]),
);

export function interiorOf(room: string): Interior {
  const interior = INTERIORS.get(room);
  if (!interior) throw new Error(`Nobody can hide in "${room}"`);
  return interior;
}
