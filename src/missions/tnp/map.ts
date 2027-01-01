// The floor plan of the TnP office. No Phaser here, so it can be tested without opening the game.
// Everything is in pixels. A spot is where someone's feet are. The office was described to us in words, so sizes are a guess.

import { PEOPLE } from './people';

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Area {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
/** 0 is the ground floor. */
export type Floor = 0 | 1;

export const WORLD = { width: 2260, height: 1960 } as const;
/** Walls stand on a strip this thick, and are this tall. */
export const WALL = { thick: 12, tall: 38 } as const;

/** The lines that the walls follow: left rooms, corridor, right rooms. */
const X = { left: 480, corridor: 1060, hall: 1320, right: 2100 } as const;
const MIDDLE = (X.corridor + X.hall) / 2;

const area = (left: number, top: number, right: number, bottom: number): Area => ({ left, top, right, bottom });
const contains = ({ left, top, right, bottom }: Area, { x, y }: Point): boolean => x >= left && x <= right && y >= top && y <= bottom;
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

// ---- Rooms ----

export type Flooring = 'tiles' | 'carpet' | 'wood' | 'bare' | 'teal';
export interface Room extends Area {
  readonly floor: Floor;
  readonly flooring: Flooring;
  /** The board beside its door. Room titles only: nobody's real name goes here. */
  readonly sign?: string;
  /** The middle of its doorway. */
  readonly door?: Point;
}

const room = (floor: Floor, flooring: Flooring, bounds: Area, sign?: string, door?: Point): Room => ({ ...bounds, floor, flooring, sign, door });

export const ROOMS: readonly Room[] = [
  room(0, 'tiles', area(X.corridor, 120, X.hall, 1760)),
  room(0, 'tiles', area(X.hall, 600, X.right, 1180)),
  room(0, 'carpet', area(X.left, 120, X.corridor, 540), 'HR', { x: X.corridor, y: 430 }),
  room(0, 'wood', area(X.hall, 120, X.right, 600), 'CONFERENCE ROOM', { x: X.hall, y: 470 }),
  room(0, 'teal', area(X.left, 540, X.corridor, 860), 'OFFICE 2: COORDINATOR', { x: X.corridor, y: 730 }),
  room(0, 'teal', area(X.left, 860, X.corridor, 1180), 'OFFICE 1: PLACEMENTS', { x: X.corridor, y: 1050 }),
  room(0, 'carpet', area(X.left, 1180, X.corridor, 1640), 'INTERVIEWS 1-4', { x: X.corridor, y: 1450 }),
  room(0, 'carpet', area(X.hall, 1180, X.right, 1640), 'INTERVIEWS 5-8', { x: X.hall, y: 1450 }),

  room(1, 'tiles', area(X.corridor, 330, X.hall, 1180)),
  room(1, 'tiles', area(X.hall, 600, 1700, 1180)),
  room(1, 'teal', area(X.corridor, 120, X.hall, 330), 'ID CARDS'),
  room(1, 'carpet', area(X.left, 120, X.corridor, 1180), 'PLACEMENT STAFF', { x: X.corridor, y: 700 }),
  room(1, 'bare', area(X.hall, 120, X.right, 600), 'EMPTY SINCE 2019', { x: X.hall, y: 470 }),
  room(1, 'bare', area(1700, 600, X.right, 1180), 'RECORDS', undefined),
];

// ---- Walls ----

export interface Wall {
  readonly floor: Floor;
  readonly from: Point;
  readonly to: Point;
  readonly kind: 'wall' | 'glass';
}
type Gap = readonly [middle: number, half: number];
const DOOR = 48;

function cut(start: number, end: number, gaps: readonly Gap[]): [number, number][] {
  const pieces: [number, number][] = [];
  let from = start;
  for (const [middle, half] of [...gaps].sort((a, b) => a[0] - b[0])) {
    pieces.push([from, middle - half]);
    from = middle + half;
  }
  return [...pieces, [from, end]];
}
const across = (floor: Floor, y: number, left: number, right: number, kind: Wall['kind'] = 'wall'): Wall => ({ floor, kind, from: { x: left, y }, to: { x: right, y } });
const down = (floor: Floor, x: number, top: number, bottom: number, gaps: readonly Gap[] = []): Wall[] =>
  cut(top, bottom, gaps).map(([start, end]) => ({ floor, kind: 'wall' as const, from: { x, y: start }, to: { x, y: end } }));

export const WALLS: readonly Wall[] = [
  // Ground floor.
  across(0, 120, X.left, X.right),
  across(0, 540, X.left, X.corridor),
  across(0, 600, X.hall, X.right),
  across(0, 860, X.left, X.corridor),
  across(0, 1180, X.left, X.corridor),
  across(0, 1180, X.hall, X.right),
  across(0, 1640, X.left, X.corridor),
  across(0, 1640, X.hall, X.right),
  across(0, 1760, X.corridor, MIDDLE - 70),
  across(0, 1760, MIDDLE - 70, MIDDLE + 70, 'glass'),
  across(0, 1760, MIDDLE + 70, X.hall),
  ...down(0, X.left, 120, 1640),
  ...down(0, X.right, 120, 1640),
  ...down(0, X.corridor, 120, 1760, [[430, DOOR], [730, DOOR], [1050, DOOR], [1450, DOOR]]),
  ...down(0, X.hall, 120, 1760, [[470, DOOR], [930, 170], [1450, DOOR]]),

  // First floor.
  across(1, 120, X.left, X.right),
  across(1, 600, X.hall, X.right),
  across(1, 1180, X.left, X.right),
  ...down(1, X.left, 120, 1180),
  ...down(1, X.right, 120, 1180),
  ...down(1, X.corridor, 120, 1180, [[700, 70]]),
  ...down(1, X.hall, 120, 1180, [[470, DOOR], [960, 120]]),
  ...down(1, 1700, 600, 1180),
];

/** The glass walls between interview cubicles. Lower than real walls. */
export const PARTITION_TALL = 30;
export interface Partition extends Area {
  readonly floor: Floor;
}
const PARTITION = 6;
const upright = (floor: Floor, x: number, top: number, bottom: number): Partition => ({ floor, ...area(x - PARTITION / 2, top, x + PARTITION / 2, bottom) });
const flat = (floor: Floor, y: number, left: number, right: number): Partition => ({ floor, ...area(left, y - PARTITION / 2, right, y + PARTITION / 2) });
export const PARTITIONS: readonly Partition[] = [
  // Each room has four cubicles: two along the top, and two along the bottom.
  ...[X.left, X.hall].flatMap((left) => {
    const right = left === X.left ? X.corridor : X.right;
    const middle = (left + right) / 2;
    return [upright(0, middle, 1186, 1380), upright(0, middle, 1500, 1634), flat(0, 1380, left + 6, left + 90), flat(0, 1380, middle - 70, middle + 70), flat(0, 1380, right - 90, right - 6)];
  }),
  // The cabins of the staff upstairs.
  ...[400, 800, 1000].map((y) => flat(1, y, X.left + 6, X.left + 330)),
  upright(1, X.left + 330, 126, 300), upright(1, X.left + 330, 400, 520), upright(1, X.left + 330, 800, 900), upright(1, X.left + 330, 1000, 1080),
];

// ---- Furniture ----

export type Thing =
  | 'desk' | 'meeting' | 'chair' | 'guest' | 'notices' | 'waiting' | 'plant' | 'cooler' | 'cabinet' | 'shelf' | 'sofa' | 'files' | 'printer'
  | 'chai' | 'whiteboard' | 'boxes' | 'counter' | 'stool' | 'standee';

/** How much floor each thing covers: its width, and how far back it goes from its front edge. Chairs don't get in the way, and nobody fits past the big table. */
const FOOTPRINT: Record<Thing, readonly [width: number, deep: number]> = {
  desk: [116, 40], meeting: [740, 62], chair: [0, 0], guest: [0, 0], notices: [176, 30], waiting: [132, 26], plant: [26, 16], cooler: [30, 22], cabinet: [56, 26],
  shelf: [96, 22], sofa: [130, 40], files: [34, 20], printer: [54, 32], chai: [110, 40], whiteboard: [110, 30], boxes: [66, 36], counter: [248, 34], stool: [0, 0], standee: [48, 10],
};

/** x is the middle, and y is the front edge. */
export interface Furniture extends Point {
  readonly floor: Floor;
  readonly thing: Thing;
}
const put = (floor: Floor, thing: Thing, ...spots: (readonly [x: number, y: number])[]): Furniture[] => spots.map(([x, y]) => ({ floor, thing, x, y }));

export const FURNITURE: readonly Furniture[] = [
  // The corridor and the waiting hall.
  ...put(0, 'plant', [1086, 1738], [1296, 1738], [1350, 1160], [2070, 640]),
  ...put(0, 'standee', [1096, 1660]),
  ...put(0, 'cooler', [1296, 1290], [1086, 590]),
  ...put(0, 'waiting', [1650, 870], [1810, 870], [1970, 870], [1650, 1010], [1810, 1010], [1970, 1010]),
  ...put(0, 'notices', [1680, 640], [1190, 162]),
  ...put(0, 'shelf', [1860, 640], [1980, 640]),
  // The corner office.
  ...put(0, 'desk', [850, 305]),
  ...put(0, 'chair', [850, 256]),
  ...put(0, 'guest', [850, 372]),
  ...put(0, 'shelf', [610, 160], [720, 160]),
  ...put(0, 'sofa', [590, 500]),
  ...put(0, 'plant', [510, 166], [1030, 166]),
  ...put(0, 'cabinet', [980, 160]),
  // The conference room.
  ...put(0, 'meeting', [1710, 346]),
  ...put(0, 'chair', ...[1430, 1570, 1710, 1850, 1990].map((x) => [x, 262] as const)),
  ...put(0, 'guest', ...[1500, 1640, 1780, 1920].map((x) => [x, 400] as const)),
  ...put(0, 'whiteboard', [1710, 160]),
  ...put(0, 'plant', [1350, 166], [2070, 166], [2070, 580]),
  ...put(0, 'cabinet', [2040, 200]),
  // The two offices on the left.
  ...[540, 860].flatMap((top) => [
    ...put(0, 'desk', [700, top + 150]),
    ...put(0, 'chair', [700, top + 102]),
    ...put(0, 'guest', [670, top + 214], [740, top + 214]),
    ...put(0, 'shelf', [560, top + 40]),
    ...put(0, 'cabinet', [850, top + 40], [910, top + 40]),
    ...put(0, 'files', [520, top + 130], [966, top + 42]),
    ...put(0, 'plant', [510, top + 290]),
  ]),
  // Interview cubicles.
  ...[625, 915, 1515, 1905].flatMap((x) => [
    ...put(0, 'desk', [x, 1290], [x, 1590]),
    ...put(0, 'chair', [x, 1244], [x, 1544]),
    ...put(0, 'guest', [x, 1350]),
  ]),
  ...put(0, 'plant', [1030, 1222], [1350, 1222]),

  // Upstairs: the clerk's window, and the landing.
  ...put(1, 'counter', [MIDDLE, 364]),
  ...put(1, 'shelf', [1130, 160], [1250, 160]),
  ...put(1, 'printer', [1268, 262]),
  ...put(1, 'plant', [1350, 1160], [1086, 1160], [1296, 1160]),
  ...put(1, 'cooler', [1296, 660]),
  ...put(1, 'waiting', [1560, 1140]),
  // The staff.
  ...[230, 500, 900, 1090].flatMap((y) => [...put(1, 'desk', [620, y]), ...put(1, 'chair', [620, y - 48]), ...put(1, 'cabinet', [744, y - 40]), ...put(1, 'files', [520, y - 10])]),
  ...[260, 470, 930, 1130].map((y): Furniture => ({ floor: 1, thing: 'desk', x: 940, y })),
  ...[212, 422, 882, 1082].map((y): Furniture => ({ floor: 1, thing: 'chair', x: 940, y })),
  ...put(1, 'plant', [1030, 166], [1030, 560]),
  ...put(1, 'printer', [860, 160]),
  // The big empty room, which is not quite empty.
  ...put(1, 'chai', [1660, 320]),
  ...put(1, 'boxes', [2050, 200], [2040, 560]),
  ...put(1, 'stool', [1500, 180], [1540, 176], [1960, 420]),
  ...put(1, 'whiteboard', [1560, 160]),
  // Records.
  ...put(1, 'shelf', [1780, 660], [1900, 660], [2020, 660], [1780, 800], [1900, 800], [2020, 800]),
  ...put(1, 'files', [1800, 1000], [1860, 1040], [1990, 980], [1930, 1100]),
  ...put(1, 'boxes', [2030, 1120]),
];

// ---- Places that matter ----

/** The stairs are at the same place on both floors. They go up towards the top of the screen. */
export const STAIRS: Area = area(1400, 720, 1540, 880);
/** Walking in here takes the player to the other floor. */
const STAIRS_MOUTH: Area = area(1400, 860, 1540, 892);
const NEAR_STAIRS: Area = area(1380, 850, 1560, 910);
export const AFTER_STAIRS: Point = { x: 1470, y: 940 };
export const isOnStairs = (spot: Point): boolean => contains(STAIRS_MOUTH, spot);

export interface Place extends Point {
  readonly floor: Floor;
}
export const ENTRANCE: Place = { floor: 0, x: MIDDLE, y: 1700 };
export const CLERK: Place = { floor: 1, x: MIDDLE, y: 400 };
export const CHAI: Place = { floor: 1, x: 1660, y: 356 };

/** Where each round happens: where to stand to sit down, and the seat itself. */
export const ROUND_PLACES: Record<1 | 2 | 3, { readonly stand: Place; readonly seat: Point }> = {
  1: { stand: { floor: 0, x: 915, y: 1400 }, seat: { x: 915, y: 1352 } },
  2: { stand: { floor: 0, x: 1420, y: 470 }, seat: { x: 1990, y: 264 } },
  3: { stand: { floor: 0, x: 850, y: 420 }, seat: { x: 850, y: 374 } },
};
/** The HR asks the first questions in the cubicle, then hurries back to the corner office. */
export const HR_PLACES: Record<1 | 2 | 3, Point> = { 1: { x: 915, y: 1246 }, 2: { x: 850, y: 258 }, 3: { x: 850, y: 258 } };
/** Just outside the corner office. */
export const DEMO_START: Place = { floor: 0, x: 1180, y: 560 };

// ---- Where people can walk ----

/** How much room the player's feet need on each side. */
const FEET = { wide: 13, deep: 7 } as const;

const solidWall = ({ from, to }: Wall): Area => area(from.x - WALL.thick / 2, from.y - WALL.thick / 2, to.x + WALL.thick / 2, to.y + WALL.thick / 2);
const solidThing = ({ thing, x, y }: Furniture): Area => {
  const [width, deep] = FOOTPRINT[thing];
  return area(x - width / 2, y - deep, x + width / 2, y);
};
const SOLID: Record<Floor, readonly Area[]> = { 0: solidsOn(0), 1: solidsOn(1) };
function solidsOn(floor: Floor): Area[] {
  const here = (thing: { readonly floor: Floor }) => thing.floor === floor;
  return [
    ...WALLS.filter(here).map(solidWall),
    ...PARTITIONS.filter(here),
    ...FURNITURE.filter(here).filter(({ thing }) => FOOTPRINT[thing][0] > 0).map(solidThing),
    ...PEOPLE.filter(here).filter(({ isInTheWay }) => isInTheWay).map(({ x, y }) => area(x - 12, y - 8, x + 12, y + 3)),
    // The sides of the stairs, so that the only way in is from the front.
    area(STAIRS.left - 10, STAIRS.top, STAIRS.left, STAIRS.bottom),
    area(STAIRS.right, STAIRS.top, STAIRS.right + 10, STAIRS.bottom),
    area(STAIRS.left, STAIRS.top, STAIRS.right, STAIRS.bottom - 24),
  ];
}
const INDOORS: Record<Floor, readonly Area[]> = { 0: ROOMS.filter(({ floor }) => floor === 0), 1: ROOMS.filter(({ floor }) => floor === 1) };

/** Whether the player's feet fit here. */
export function fits(floor: Floor, { x, y }: Point, { wide, deep }: { wide: number; deep: number } = FEET): boolean {
  if (!INDOORS[floor].some((each) => contains(each, { x, y }))) return false;
  return !SOLID[floor].some(({ left, top, right, bottom }) => x + wide > left && x - wide < right && y + deep > top && y - deep < bottom);
}

// ---- Finding the way ----

const CELL = 20;
const COLUMNS = Math.ceil(WORLD.width / CELL);
const ROWS = Math.ceil(WORLD.height / CELL);
const STEPS = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]] as const;
const FAR_AWAY = 0xffff;

const cellOf = ({ x, y }: Point): number => Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL);
const middleOf = (cell: number): Point => ({ x: ((cell % COLUMNS) + 0.5) * CELL, y: (Math.floor(cell / COLUMNS) + 0.5) * CELL });

const MIDDLES: readonly Point[] = Array.from({ length: COLUMNS * ROWS }, (_, cell) => middleOf(cell));

const openCells = new Map<Floor, readonly boolean[]>();
function openOn(floor: Floor): readonly boolean[] {
  let open = openCells.get(floor);
  if (!open) {
    open = Array.from({ length: COLUMNS * ROWS }, (_, cell) => fits(floor, middleOf(cell), { wide: 15, deep: 9 }));
    openCells.set(floor, open);
  }
  return open;
}

/** The walking distance from everywhere on a floor to one spot. */
type Way = Uint16Array;
const ways = new Map<string, Way>();

function wayTo({ floor, x, y }: Place, isBlocked?: (spot: Point) => boolean): Way {
  const name = `${floor}:${x}:${y}`;
  const known = isBlocked ? undefined : ways.get(name);
  if (known) return known;
  // The way to anywhere else goes around the stairs.
  const isForStairs = isOnStairs({ x, y });
  const open = openOn(floor).map((isOpen, cell) => isOpen && (isForStairs || !contains(NEAR_STAIRS, MIDDLES[cell]!)) && !isBlocked?.(MIDDLES[cell]!));
  const way = new Uint16Array(open.length).fill(FAR_AWAY);
  const start = nearestCell({ x, y }, (cell) => open[cell] === true);
  if (start !== undefined) way[start] = 0;
  const waiting: number[][] = start === undefined ? [] : [[start]];
  for (let cost = 0; cost < waiting.length; cost++) {
    for (const cell of waiting[cost] ?? []) {
      if (way[cell] !== cost) continue;
      for (const [right, below, extra] of STEPS) {
        const next = cell + right + below * COLUMNS;
        // No cutting corners: both cells beside a slanted step must be open too.
        if (!open[next] || !open[cell + right] || !open[cell + below * COLUMNS] || way[next]! <= cost + extra) continue;
        way[next] = cost + extra;
        (waiting[cost + extra] ??= []).push(next);
      }
    }
  }
  if (!isBlocked) ways.set(name, way);
  return way;
}

function nearestCell(spot: Point, isGood: (cell: number) => boolean): number | undefined {
  const cell = cellOf(spot);
  for (let reach = 0; reach < 6; reach++) {
    for (let below = -reach; below <= reach; below++) {
      for (let right = -reach; right <= reach; right++) {
        const near = cell + right + below * COLUMNS;
        if (Math.max(Math.abs(right), Math.abs(below)) === reach && isGood(near)) return near;
      }
    }
  }
  return undefined;
}

/** Whether nothing solid is between two spots that are close together. */
const isClearBetween = (from: Place, to: Point): boolean =>
  [0.25, 0.5, 0.75].every((part) => fits(from.floor, { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }, { wide: 1, deep: 1 }));

/** The next place to walk to. The way to another floor is by the stairs. */
export const nextPlace = (from: Place, to: Place): Place => (from.floor === to.floor ? to : { floor: from.floor, x: AFTER_STAIRS.x, y: STAIRS_MOUTH.bottom - 12 });

/** Spots along the way, one for each step, until `most` or the end. Empty if there is no way. It goes around blocked spots. */
export function pathTo(from: Place, to: Place, most: number, isBlocked?: (spot: Point) => boolean): Point[] {
  const place = nextPlace(from, to);
  const way = wayTo(place, isBlocked);
  const start = nearestCell(from, (near) => way[near] !== FAR_AWAY && isClearBetween(from, MIDDLES[near]!));
  if (start === undefined) return [];
  let cell: number = start;
  const path: Point[] = [middleOf(start)];
  while (path.length < most) {
    let best: number = cell;
    for (const [right, below] of STEPS) {
      const next: number = cell + right + below * COLUMNS;
      if (way[next]! < way[best]!) best = next;
    }
    if (best === cell) return [...path, place];
    cell = best;
    path.push(middleOf(cell));
  }
  return path;
}

/** How far it is to walk on one floor, or Infinity if there is no way. */
export function walkingDistance(from: Place, to: Point): number {
  const way = wayTo({ ...to, floor: from.floor });
  const cell = nearestCell(from, (near) => way[near] !== FAR_AWAY);
  return cell === undefined ? Infinity : (way[cell]! / 5) * CELL;
}
