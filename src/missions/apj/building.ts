// Where everything is in the APJ building, and how far it is to walk. No Phaser here, so it can be tested by itself.

export interface Point {
  readonly x: number;
  readonly y: number;
}
/** x and y are the centre. */
export interface Box extends Point {
  readonly width: number;
  readonly height: number;
}

export const WORLD = { width: 3200, height: 1980 } as const;
/** The part of a person that bumps into things. */
const FEET = { width: 24, height: 20 } as const;

const fromEdges = (left: number, top: number, right: number, bottom: number): Box => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2,
  width: right - left,
  height: bottom - top,
});

// Three corridors, one below the other, joined by two side passages.
export const CORRIDOR_HEIGHT = 200;
export const CORRIDORS = [
  { top: 240, right: 2600 },
  { top: 920, right: 2600 },
  { top: 1600, right: 3120 },
] as const;
export const CORRIDOR_LEFT = 80;
export const PASSAGES = [780, 1900] as const;
export const PASSAGE_WIDTH = 160;
/** Each corridor has stairs in the middle, split by a rail. */
export const STAIRS = { left: 1200, right: 1480 } as const;
/** Rooms are on the left or the right of this. */
export const MIDDLE = (STAIRS.left + STAIRS.right) / 2;

export const FLOORS: readonly Box[] = [
  ...CORRIDORS.map(({ top, right }) => fromEdges(CORRIDOR_LEFT, top, right, top + CORRIDOR_HEIGHT)),
  ...PASSAGES.map((x) => fromEdges(x - PASSAGE_WIDTH / 2, CORRIDORS[0].top, x + PASSAGE_WIDTH / 2, CORRIDORS[2].top + 100)),
];

export interface Room {
  readonly id: number;
  /** The middle of the door. */
  readonly x: number;
  /** 0 is the top corridor. */
  readonly corridor: 0 | 1 | 2;
  /** Which side of the corridor the door is on. */
  readonly wall: 'top' | 'bottom';
}

const LEFT_DOORS = 320;
const RIGHT_DOORS = 2360;
/** The numbers go down the left side and back up the right side, so 1 is across from 10. APJ 11 is where nobody looks. */
export const ROOMS: readonly Room[] = [
  { id: 1, x: LEFT_DOORS, corridor: 0, wall: 'top' },
  { id: 2, x: LEFT_DOORS, corridor: 0, wall: 'bottom' },
  { id: 3, x: LEFT_DOORS, corridor: 1, wall: 'top' },
  { id: 4, x: LEFT_DOORS, corridor: 1, wall: 'bottom' },
  { id: 5, x: LEFT_DOORS, corridor: 2, wall: 'top' },
  { id: 6, x: RIGHT_DOORS, corridor: 2, wall: 'top' },
  { id: 7, x: RIGHT_DOORS, corridor: 1, wall: 'bottom' },
  { id: 8, x: RIGHT_DOORS, corridor: 1, wall: 'top' },
  { id: 9, x: RIGHT_DOORS, corridor: 0, wall: 'bottom' },
  { id: 10, x: RIGHT_DOORS, corridor: 0, wall: 'top' },
  { id: 11, x: 2900, corridor: 2, wall: 'top' },
];

export function roomById(id: number): Room {
  const room = ROOMS.find((candidate) => candidate.id === id);
  if (!room) throw new Error(`There is no APJ ${id}`);
  return room;
}

/** Just through the door, for the picture of the player going in. */
export const insideOf = (room: Room): Point => ({ x: room.x, y: doorstep(room).y + (room.wall === 'top' ? -14 : 14) });

const DOOR = { halfWidth: 38, reach: 24 } as const;

/** Where someone stands to go in. */
export function doorstep({ x, corridor, wall }: Room): Point {
  const { top } = CORRIDORS[corridor];
  return { x, y: wall === 'top' ? top + FEET.height / 2 : top + CORRIDOR_HEIGHT - FEET.height / 2 };
}

/** The room whose door this person is at, if any. */
export function doorAt({ x, y }: Point): Room | undefined {
  return ROOMS.find((room) => Math.abs(x - room.x) <= DOOR.halfWidth && Math.abs(y - doorstep(room).y) <= DOOR.reach - FEET.height / 2);
}

export interface Furniture extends Box {
  readonly kind: 'lockers' | 'bench' | 'plant' | 'planter';
}

const DEPTH = 30;
export const FURNITURE: readonly Furniture[] = CORRIDORS.flatMap(({ top, right }, corridor) => {
  const byTopWall = (kind: Furniture['kind'], x: number, width: number): Furniture => ({ kind, x, y: top + DEPTH / 2, width, height: DEPTH });
  const byBottomWall = (x: number): Furniture => ({ kind: 'planter', x, y: top + CORRIDOR_HEIGHT - DEPTH / 2, width: 150, height: DEPTH });
  return [
    byTopWall('lockers', 170, 96),
    byTopWall('plant', 430, 40),
    byTopWall('bench', 1010, 110),
    byTopWall('lockers', corridor === 1 ? 1130 : 600, 96),
    byTopWall('lockers', 1590, 96),
    byTopWall('plant', 1690, 40),
    byTopWall('bench', 2130, 110),
    byTopWall('plant', 2480, 40),
    byBottomWall(540),
    byBottomWall(1040),
    byBottomWall(1650),
    byBottomWall(2120),
    ...(right > 3000 ? [byTopWall('bench', 2690, 110), byBottomWall(2700)] : []),
  ];
});

const RAILS: readonly Box[] = CORRIDORS.map(({ top }) =>
  fromEdges(STAIRS.left, top + CORRIDOR_HEIGHT / 2 - 8, STAIRS.right, top + CORRIDOR_HEIGHT / 2 + 8),
);

/** Everywhere a crowd can fill the whole way across. */
export const CROWD_SPOTS: readonly Box[] = [
  ...CORRIDORS.map(({ top }) => ({
    x: MIDDLE,
    y: top + CORRIDOR_HEIGHT / 2,
    width: 110,
    height: CORRIDOR_HEIGHT,
  })),
  ...PASSAGES.flatMap((x) =>
    [680, 1360].map((y) => ({ x, y, width: PASSAGE_WIDTH, height: 90 })),
  ),
];

/** Hides rounding, which would otherwise catch people on corners. */
const SLACK = 0.5;
const isInside = (x: number, y: number, box: Box) =>
  Math.abs(x - box.x) <= box.width / 2 + SLACK && Math.abs(y - box.y) <= box.height / 2 + SLACK;
const isTouching = ({ x, y }: Point, box: Box) =>
  Math.abs(x - box.x) < (FEET.width + box.width) / 2 - SLACK && Math.abs(y - box.y) < (FEET.height + box.height) / 2 - SLACK;

export function canStand(at: Point, crowds: readonly Box[] = []): boolean {
  const [across, down] = [FEET.width / 2, FEET.height / 2];
  const isOnFloor = [-across, across].every((dx) =>
    [-down, down].every((dy) => FLOORS.some((floor) => isInside(at.x + dx, at.y + dy, floor))),
  );
  return isOnFloor && ![...FURNITURE, ...RAILS, ...crowds].some((box) => isTouching(at, box));
}

/** How far someone is helped past a corner, in pixels. */
const CORNER = 16;

/** Moves as far as there is room, sliding along walls. */
export function walk(from: Point, dx: number, dy: number, crowds: readonly Box[]): Point {
  let at = from;
  for (const [stepX, stepY] of [[dx, 0], [0, dy]] as const) {
    for (const share of [1, 0.5, 0.25]) {
      const next = { x: at.x + stepX * share, y: at.y + stepY * share };
      if (!canStand(next, crowds)) continue;
      at = next;
      break;
    }
  }
  const isStopped = at.x === from.x && at.y === from.y;
  return isStopped && (dx === 0 || dy === 0) ? aroundCorner(from, dx, dy, crowds) : at;
}

/** Turning a little too early shouldn't stop anyone, so this slides them past a corner they only just caught. */
function aroundCorner(from: Point, dx: number, dy: number, crowds: readonly Box[]): Point {
  const pace = Math.abs(dx + dy);
  const aside = (distance: number): Point => (dx === 0 ? { x: from.x + distance, y: from.y } : { x: from.x, y: from.y + distance });
  for (let distance = 2; distance <= CORNER; distance += 2) {
    for (const side of [-1, 1]) {
      const clear = aside(side * distance);
      if (!canStand({ x: clear.x + dx, y: clear.y + dy }, crowds)) continue;
      const next = aside(side * Math.min(distance, pace));
      if (canStand(next, crowds)) return next;
    }
  }
  return from;
}

// ---- Distances. The building is cut into small squares, and each knows how many steps it is from one place. ----

const SQUARE = 20;
const ACROSS = WORLD.width / SQUARE;
const DOWN = WORLD.height / SQUARE;
const middleOf = (square: number): Point => ({
  x: (square % ACROSS) * SQUARE + SQUARE / 2,
  y: Math.floor(square / ACROSS) * SQUARE + SQUARE / 2,
});

/** The squares where someone can stand when there are no crowds. Worked out once, because it never changes. */
const OPEN = Array.from({ length: ACROSS * DOWN }, (_, square) => canStand(middleOf(square)));

/** How far everywhere is from one place, going around walls and crowds. */
export class Distances {
  readonly #steps: Int32Array;

  constructor(place: Point, crowds: readonly Box[] = []) {
    this.#steps = new Int32Array(ACROSS * DOWN).fill(-1);
    const isOpen = (square: number) => OPEN[square] && !crowds.some((crowd) => isTouching(middleOf(square), crowd));
    const first = Math.floor(place.y / SQUARE) * ACROSS + Math.floor(place.x / SQUARE);
    // Someone can stand partly across two squares, so begin from every open one around them.
    const queue = [first, ...neighbours(first)].filter(isOpen);
    for (const square of queue) this.#steps[square] = square === first ? 0 : 1;
    for (let index = 0; index < queue.length; index++) {
      const square = queue[index]!;
      // Doors are only for going in, so no way leads past one.
      const door = doorAt(middleOf(square));
      if (door && door !== doorAt(place)) continue;
      for (const next of neighbours(square)) {
        if (this.#steps[next] !== -1 || !isOpen(next)) continue;
        this.#steps[next] = this.#steps[square]! + 1;
        queue.push(next);
      }
    }
  }

  /** In pixels, or Infinity if there is no way. */
  from(point: Point): number {
    const steps = this.#nearest(point)?.steps;
    return steps === undefined ? Infinity : steps * SQUARE;
  }

  /** Where to walk next to get there from here. */
  nextStep(point: Point): Point {
    const nearest = this.#nearest(point);
    if (!nearest) return point;
    const here = middleOf(nearest.square);
    const closer = neighbours(nearest.square).find((square) => this.#steps[square] === nearest.steps - 1);
    if (closer === undefined) return here;
    const next = middleOf(closer);
    // Lines up with the next square first, so nobody catches on a corner.
    const offLine = next.x === here.x ? point.x - here.x : point.y - here.y;
    return Math.abs(offLine) > 4 ? here : next;
  }

  #nearest({ x, y }: Point): { square: number; steps: number } | undefined {
    const here = Math.floor(y / SQUARE) * ACROSS + Math.floor(x / SQUARE);
    for (const square of [here, ...neighbours(here)]) {
      const steps = this.#steps[square];
      if (steps !== undefined && steps >= 0) return { square, steps };
    }
    return undefined;
  }
}

/** Nobody can stand at the edge of the world, so there is no need to stop at it. */
const neighbours = (square: number) => [square - 1, square + 1, square - ACROSS, square + ACROSS];
