// Where everything is in APJ. x goes right and z comes towards the player, in metres or so. No Phaser here.

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Something solid. x and z are its centre. */
export interface Block extends Spot {
  readonly width: number;
  readonly depth: number;
  readonly kind: 'locker' | 'plants' | 'bench' | 'desk' | 'computers' | 'podium';
}

/** A room number, or nothing for the corridors. */
export type Place = number | undefined;

export interface Room {
  readonly id: number;
  readonly name: string;
  /** Where the chit or the chai is. */
  readonly item: Spot;
  readonly tip: string;
  /** Only rooms with a chit. The four letters make a word. */
  readonly chit?: { readonly letter: string; readonly joke: string };
}

export const END_SEM_ROOM = 11;
export const LAB = 10;
export const VIVA_ROOM = 7;

const CHIT_ROOMS: readonly Room[] = [
  {
    id: 1,
    name: 'Maths',
    item: { x: -8, z: -2.25 },
    tip: 'Move next to an empty chair. Press F to sit and blend in.',
    chit: { letter: 'B', joke: 'Found x. It was on the last page.' },
  },
  {
    id: LAB,
    name: 'Computer lab',
    item: { x: 8, z: -2.25 },
    tip: 'A CCTV camera sweeps the side aisle. Watch for the blue beam.',
    chit: { letter: 'U', joke: 'It works on the lab PC. Nobody touch anything.' },
  },
  {
    id: VIVA_ROOM,
    name: 'Viva',
    item: { x: -8, z: 0.45 },
    tip: 'Two examiners. One covers the back row. Throw a plane.',
    chit: { letter: 'N', joke: '“What did you contribute?” “The Google Meet link.”' },
  },
  {
    id: END_SEM_ROOM,
    name: 'End sem',
    item: { x: 12.3, z: -4.2 },
    tip: 'The projector keeps tripping the power. Move when the lights dip.',
    chit: { letter: 'K', joke: 'The last question was printed on the back. Of course.' },
  },
];

export const ROOMS: readonly Room[] = Array.from({ length: 11 }, (_, index) => {
  const id = index + 1;
  return (
    CHIT_ROOMS.find((room) => room.id === id) ?? {
      id,
      name: 'Study break',
      item: { x: id % 2 ? 8 : -8, z: -2.25 },
      tip: 'Free chai! Grab it for 8 extra seconds and a paper plane.',
    }
  );
});

export function roomById(id: number): Room {
  const room = ROOMS[id - 1];
  if (!room) throw new Error(`There is no APJ ${id}`);
  return room;
}

// ---- The corridors: three rows, joined by two side passages. The right half is one floor up. ----

/** How far apart the three rows are. */
export const ROW = 21;
/** The side passages are this far left and right of the middle. */
export const PASSAGE = 12;

interface Area {
  readonly left: number;
  readonly right: number;
  readonly back: number;
  readonly front: number;
}

export const PATHS: readonly Area[] = [
  { left: -27, right: 27, back: -5, front: 5 },
  { left: -27, right: 27, back: 16, front: 26 },
  { left: -27, right: 42, back: 37, front: 47 },
  ...[-PASSAGE, PASSAGE].flatMap((x) => [5, 26].map((back) => ({ left: x - 3, right: x + 3, back, front: back + 11 }))),
];

/** Stairs fill the corridor this far each side of the middle. */
const STAIRS_REACH = 6;
/** One staircase for each pair of rooms across from each other. z is its middle. */
export const STAIRCASES = [
  { rooms: [1, 10], z: -2.79, width: 4.42 },
  { rooms: [2, 9], z: 2.79, width: 4.42 },
  { rooms: [3, 8], z: 18.21, width: 4.42 },
  { rooms: [4, 7], z: 23.79, width: 4.42 },
  { rooms: [5, 6], z: 42, width: 10 },
] as const;

/** How high the corridor floor is: 0 on the left, 3 on the right, and stairs between them. */
export const heightAt = (x: number): number => Math.max(0, Math.min(3, (x + STAIRS_REACH) / 4));
export const isOnStairs = (x: number): boolean => Math.abs(x) < STAIRS_REACH;

export const isCorridor = ({ x, z }: Spot): boolean =>
  (!isOnStairs(x) || STAIRCASES.some((stairs) => Math.abs(z - stairs.z) <= stairs.width / 2)) &&
  PATHS.some(({ left, right, back, front }) => x >= left && x <= right && z >= back && z <= front);

export interface Door extends Spot {
  readonly room: number;
  /** Its room is below the corridor, so people come out of it facing up. */
  readonly isFront: boolean;
}

export const DOORS: readonly Door[] = [
  ...STAIRCASES.flatMap(({ rooms }, index) =>
    rooms.map((room, side) => {
      const isFront = index % 2 === 1;
      return { room, x: side ? 19 : -19, z: Math.floor(index / 2) * ROW + (isFront ? 4.5 : -4.5), isFront };
    }),
  ),
  { room: 11, x: 36, z: 37.5, isFront: false },
];

export function doorOf(room: number): Door {
  const door = DOORS.find((candidate) => candidate.room === room);
  if (!door) throw new Error(`APJ ${room} has no door`);
  return door;
}

export const BUS_STOP: Spot = { x: -24, z: 43 };
export const ENTRANCE: Spot = { x: -24, z: 0 };
/** Where the demo starts: in the passage above APJ 7. */
export const NEAR_VIVA: Spot = { x: PASSAGE, z: 8 };

// ---- Inside the rooms. The way out is at the bottom. ----

const isWide = (room: Place) => room === END_SEM_ROOM;
/** How far the walls are from the middle of a room. */
export const wallsOf = (room: Place): Spot => (isWide(room) ? { x: 14, z: 10 } : { x: 10, z: 7 });
export const wayOutOf = (room: Place): Spot => ({ x: 0, z: isWide(room) ? 9 : 6.42 });
/** Where people stand after they walk in, or are sent back to the door. */
export const justInside = (room: Place): Spot => ({ x: 0, z: isWide(room) ? 8.83 : 5.92 });

function furnish(place: Place): Block[] {
  if (place === undefined) {
    const rows = [0, ROW, ROW * 2].flatMap((z) =>
      [-1, 1].flatMap((side): Block[] => [
        { x: side * 23, z: z - 2.45, width: 2, depth: 1.3, kind: 'locker' },
        { x: side * 15, z: z + 2.9, width: 3.25, depth: 1.24, kind: 'plants' },
        { x: side * 10, z: z - 2.7, width: 2.8, depth: 1, kind: 'bench' },
      ]),
    );
    return [...rows, { x: 30, z: 44.6, width: 3.6, depth: 1.24, kind: 'plants' }];
  }

  const blocks: Block[] = [];
  const kind = place === LAB ? 'computers' : 'desk';
  for (const row of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      let x = side * 4.58;
      if (place === VIVA_ROOM && row === 1 && side === 1) x += 1.4;
      if (place === LAB && row === 2 && side === -1) x -= 1.3;
      blocks.push({ x, z: row * 2.68 - 0.95, width: 5.68, depth: 1.25, kind });
    }
  }
  if (isWide(place)) {
    for (const side of [-1, 1]) {
      for (const row of [0, 1, 2]) blocks.push({ x: side * 10.5, z: row * 2.68 - 0.95, width: 4.1, depth: 1.25, kind });
    }
    for (const side of [-1, 1]) blocks.push({ x: side * 4.58, z: 7.1, width: 5.68, depth: 1.25, kind });
  }
  return [...blocks, { x: -5.2, z: -5.78, width: 2.8, depth: 1.15, kind: 'podium' }];
}

const FURNITURE = new Map<Place, readonly Block[]>([undefined, ...ROOMS.map(({ id }) => id)].map((place) => [place, furnish(place)]));
export const furnitureIn = (place: Place): readonly Block[] => FURNITURE.get(place) ?? [];

/** How much room a person needs around them. */
const ELBOWS = 0.35;

export function canStand(at: Spot, place: Place): boolean {
  const walls = wallsOf(place);
  const isInside =
    place === undefined ? isCorridor(at) : Math.abs(at.x) <= walls.x - ELBOWS - 0.03 && Math.abs(at.z) <= walls.z - ELBOWS - 0.27;
  return (
    isInside &&
    !furnitureIn(place).some(
      (block) => Math.abs(at.x - block.x) < block.width / 2 + ELBOWS && Math.abs(at.z - block.z) < block.depth / 2 + ELBOWS,
    )
  );
}

export const distance = (from: Spot, to: Spot): number => Math.hypot(from.x - to.x, from.z - to.z);

// ---- Seats. Some already have students in them. ----

export interface Seat extends Spot {
  readonly isTaken: boolean;
  readonly isBench: boolean;
}

const SEAT_REACH = 2.05;

function seatsOf(block: Block, index: number): Seat[] {
  if (block.kind === 'bench') return [-0.8, 0, 0.8].map((dx) => ({ x: block.x + dx, z: block.z, isTaken: false, isBench: true }));
  if (block.kind !== 'desk' && block.kind !== 'computers') return [];
  return [0, 1, 2, 3].map((place) => ({
    x: block.x + ((place - 1.5) * block.width) / 4,
    z: block.z + 0.045,
    isTaken: (place + index) % 4 === 0,
    isBench: false,
  }));
}

const SEATS = new Map([...FURNITURE].map(([place, blocks]) => [place, blocks.flatMap(seatsOf)]));

/** The closest seat, even if someone is in it. */
export function seatNear(at: Spot, place: Place): Seat | undefined {
  const seats = SEATS.get(place)!.filter((seat) => distance(at, seat) < SEAT_REACH);
  return seats.reduce<Seat | undefined>((best, seat) => (best && distance(at, best) <= distance(at, seat) ? best : seat), undefined);
}

// ---- The way ----

/** The next corner to walk to on the way to a door or the bus stop, or nothing if it is straight ahead. */
export function nextCorner(from: Spot, to: Spot): Spot | undefined {
  const side = from.x > 0 ? 1 : -1;
  const passage = side * PASSAGE;
  const row = Math.round(from.z / ROW) * ROW;
  const goalRow = Math.round(to.z / ROW) * ROW;
  const isInPassage = Math.abs(row - from.z) > 5;
  if (isInPassage) return { x: passage, z: (from.z < goalRow ? Math.ceil(from.z / ROW) : Math.floor(from.z / ROW)) * ROW };
  if (row !== goalRow) {
    if (Math.abs(from.x - passage) > 1.73) return { x: passage, z: row };
    return { x: passage, z: row + Math.sign(goalRow - row) * ROW };
  }
  const mustCrossStairs = side * to.x < 0;
  if (mustCrossStairs && Math.abs(from.x) > 4) {
    if (Math.abs(from.x) > 8) return { x: side * 7.5, z: row }; // past the bench first
    const stairs = row === ROW * 2 ? row : row + (to.z > row ? 2.79 : -2.79);
    if (!isOnStairs(from.x) && Math.abs(from.z - stairs) > 1.92) return { x: side * 7.5, z: stairs };
    return { x: -passage, z: stairs };
  }
  return Math.abs(from.x - to.x) > 4 ? { x: to.x, z: goalRow } : undefined;
}
