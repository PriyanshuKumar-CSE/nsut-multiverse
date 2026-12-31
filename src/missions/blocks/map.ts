// The floor plan of Blocks 4, 8A and 5. No Phaser here, so it can be tested without opening the game.
// Traced from a rough ground-floor plan, in its own units: about 10.5 of them make a metre.
// The upper floors are a guess: the same rooms, with the courtyards open to the ground below.

export interface Point {
  readonly x: number;
  readonly y: number;
}
export type Shape = readonly Point[];

/** 0 is the ground floor. */
export type Floor = 0 | 1 | 2;

export type RoomKind = 'class' | 'lab' | 'office' | 'wc' | 'stairs' | 'lift' | 'well';

export interface Door extends Point {
  /** Points out of the room, and is 1 long. */
  readonly out: Point;
}

export interface Room {
  /** Such as "4-O" for class O in Block 4. */
  readonly id: string;
  readonly block: '4' | '5' | '8A';
  readonly kind: RoomKind;
  /** The letter on the plan, if it has one. */
  readonly letter?: string;
  readonly shape: Shape;
  readonly door?: Door;
}

export const PLAN = { width: 2000, height: 900 } as const;

type Corner = readonly [x: number, y: number];
const shape = (...corners: Corner[]): Shape => corners.map(([x, y]) => ({ x, y }));
const box = (left: number, top: number, right: number, bottom: number): Shape =>
  shape([left, top], [right, top], [right, bottom], [left, bottom]);

/** Block 5 is Block 4 seen in a mirror. */
const mirror = ({ x, y }: Point): Point => ({ x: 2004 - x, y: y - 15 });
const inBothBlocks = (shapes: readonly Shape[]): Shape[] => [...shapes, ...shapes.map((each) => each.map(mirror))];

// ---- Rooms ----

const DIAGONAL = Math.SQRT1_2;
const OUT = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  upLeft: { x: -DIAGONAL, y: -DIAGONAL },
  upRight: { x: DIAGONAL, y: -DIAGONAL },
  downLeft: { x: -DIAGONAL, y: DIAGONAL },
  downRight: { x: DIAGONAL, y: DIAGONAL },
} as const;
const door = (x: number, y: number, out: keyof typeof OUT): Door => ({ x, y, out: OUT[out] });

type BlockRoom = Omit<Room, 'id' | 'block'> & { readonly name: string };

const BLOCK_4: readonly BlockRoom[] = [
  // Along the top.
  { name: 'W', kind: 'class', shape: shape([149, 172], [308, 169], [308, 238], [270, 238], [270, 312], [149, 316]), door: door(270, 268, 'right') },
  { name: 'WC', kind: 'wc', shape: shape([182, 317], [270, 312], [270, 340], [212, 340], [189, 359], [165, 335]), door: door(270, 326, 'right') },
  { name: 'WELL', kind: 'well', shape: shape([212, 340], [242, 340], [242, 369], [214, 388], [189, 359]) },
  { name: 'LAB-W', kind: 'lab', shape: shape([165, 335], [189, 359], [214, 388], [242, 369], [242, 340], [270, 340], [270, 413], [138, 549], [42, 453]), door: door(242, 441, 'downRight') },
  { name: 'SHAFT', kind: 'well', shape: box(303, 271, 350, 337) },
  { name: 'STAIRS-NW', kind: 'stairs', shape: box(310, 221, 352, 240), door: door(331, 240, 'down') },
  { name: 'P', kind: 'class', shape: shape([353, 169], [409, 167], [409, 238], [353, 238]), door: door(381, 238, 'down') },
  { name: 'A', kind: 'office', letter: 'A', shape: shape([409, 160], [487, 158], [487, 238], [409, 238]), door: door(449, 238, 'down') },
  { name: 'B', kind: 'office', letter: 'B', shape: box(619, 156, 661, 238), door: door(640, 238, 'down') },
  { name: 'D', kind: 'office', letter: 'D', shape: shape([683, 164], [735, 162], [735, 238], [683, 238]), door: door(706, 238, 'down') },
  { name: 'STAIRS-NE', kind: 'stairs', shape: box(736, 218, 777, 240), door: door(756, 240, 'down') },
  // The left wing: outside, then beside the courtyard.
  { name: 'Q', kind: 'class', shape: shape([228, 507], [277, 556], [201, 633], [180, 612], [189, 604], [156, 576]), door: door(253, 531, 'upRight') },
  { name: 'R', kind: 'class', shape: shape([277, 556], [336, 613], [258, 692], [201, 633]), door: door(307, 584, 'upRight') },
  { name: 'LAB-S', kind: 'lab', shape: shape([336, 613], [394, 669], [318, 746], [312, 749], [258, 692]), door: door(365, 641, 'upRight') },
  { name: 'STAIRS-SW', kind: 'stairs', shape: shape([394, 669], [424, 699], [394, 804], [369, 784], [388, 769], [366, 748], [345, 769], [321, 744]), door: door(408, 683, 'upRight') },
  { name: 'L', kind: 'class', letter: 'L', shape: shape([424, 701], [472, 701], [472, 806], [451, 828], [412, 826], [394, 804]), door: door(449, 701, 'up') },
  { name: 'LAB-X', kind: 'lab', shape: shape([306, 438], [345, 476], [297, 524], [258, 487]), door: door(277, 506, 'downLeft') },
  { name: 'T', kind: 'class', shape: shape([345, 476], [384, 514], [337, 564], [297, 524]), door: door(317, 544, 'downLeft') },
  { name: 'O', kind: 'class', letter: 'O', shape: shape([384, 514], [421, 551], [376, 601], [337, 564]), door: door(356, 582, 'downLeft') },
  { name: 'N', kind: 'class', letter: 'N', shape: shape([421, 551], [477, 601], [427, 652], [376, 601]), door: door(401, 626, 'downLeft') },
  // The right wing.
  { name: 'I', kind: 'class', letter: 'I', shape: shape([613, 701], [647, 701], [697, 801], [678, 824], [640, 826], [613, 802]), door: door(629, 701, 'up') },
  { name: 'STAIRS-SE', kind: 'stairs', shape: shape([647, 697], [675, 670], [749, 747], [739, 758], [727, 746], [708, 765], [724, 778], [697, 801]), door: door(660, 684, 'upLeft') },
  { name: 'F', kind: 'class', letter: 'F', shape: shape([675, 670], [711, 634], [786, 708], [749, 747]), door: door(693, 652, 'upLeft') },
  { name: 'E', kind: 'class', letter: 'E', shape: shape([711, 634], [773, 574], [845, 648], [786, 708]), door: door(742, 604, 'upLeft') },
  { name: 'LAB-E', kind: 'lab', shape: shape([773, 574], [853, 497], [929, 565], [845, 648]), door: door(814, 535, 'upLeft') },
  { name: 'G', kind: 'class', letter: 'G', shape: shape([671, 546], [711, 587], [654, 645], [611, 600]), door: door(682, 616, 'downRight') },
  { name: 'H', kind: 'class', shape: shape([671, 546], [730, 489], [772, 530], [711, 587]), door: door(741, 559, 'downRight') },
  { name: 'LAB-Y', kind: 'lab', shape: shape([730, 489], [784, 434], [823, 479], [772, 530]), door: door(798, 505, 'downRight') },
  { name: 'LIFT', kind: 'lift', shape: box(525, 602, 570, 666), door: door(547, 666, 'down') },
];

const BLOCK_8A: readonly BlockRoom[] = [
  { name: 'S', kind: 'class', shape: shape([779, 257], [872, 254], [872, 333], [779, 333]), door: door(825, 333, 'down') },
  { name: 'T', kind: 'class', shape: shape([872, 254], [963, 251], [963, 333], [872, 333]), door: door(917, 333, 'down') },
  { name: 'U', kind: 'class', shape: shape([1036, 251], [1129, 249], [1129, 333], [1036, 333]), door: door(1082, 333, 'down') },
  { name: 'V', kind: 'class', shape: shape([1129, 249], [1224, 247], [1224, 333], [1129, 333]), door: door(1175, 333, 'down') },
  { name: 'OFFICE-W', kind: 'office', shape: shape([780, 367], [930, 367], [930, 412], [877, 477]), door: door(843, 367, 'up') },
  { name: 'OFFICE-E', kind: 'office', shape: shape([1069, 367], [1222, 367], [1122, 470], [1069, 412]), door: door(1150, 367, 'up') },
  { name: 'WELL-W', kind: 'well', shape: shape([896, 377], [926, 377], [926, 407], [898, 440]) },
  { name: 'WELL-E', kind: 'well', shape: shape([1074, 377], [1102, 377], [1102, 438], [1074, 407]) },
  { name: 'WC', kind: 'wc', shape: box(1027, 367, 1069, 411), door: door(1027, 387, 'left') },
  { name: 'STAIRS-UP-W', kind: 'stairs', shape: box(919, 439, 961, 515), door: door(961, 477, 'right') },
  { name: 'STAIRS-UP-E', kind: 'stairs', shape: box(1036, 439, 1078, 515), door: door(1036, 477, 'left') },
];

function mirrorRoom(room: BlockRoom): BlockRoom {
  const from = room.door;
  return {
    ...room,
    shape: room.shape.map(mirror),
    door: from && { ...mirror(from), out: { x: -from.out.x, y: from.out.y } },
  };
}

const named = (block: Room['block'], rooms: readonly BlockRoom[]): Room[] =>
  rooms.map(({ name, ...room }) => ({ ...room, id: `${block}-${name}`, block }));

export const ROOMS: readonly Room[] = [
  ...named('4', BLOCK_4),
  ...named('5', BLOCK_4.map(mirrorRoom)),
  ...named('8A', BLOCK_8A),
];

export function roomNamed(id: string): Room {
  const room = ROOMS.find((each) => each.id === id);
  if (!room) throw new Error(`There is no room "${id}"`);
  return room;
}

/** Where someone stands to use a door. */
export function inFrontOf({ door: at, id }: Room): Point {
  if (!at) throw new Error(`Room "${id}" has no door`);
  return { x: at.x + at.out.x * 12, y: at.y + at.out.y * 12 };
}

export type HidingRoom = Room & { readonly door: Door };
/** Rooms the player can hide in. Offices are full of people who would tell. */
export const HIDING_ROOMS: readonly HidingRoom[] = ROOMS.filter(
  (room): room is HidingRoom => room.door !== undefined && ['class', 'lab', 'wc'].includes(room.kind),
);

// ---- Where people can walk ----

export const CORRIDORS: readonly Shape[] = [
  ...inBothBlocks([
    // Along the top, round the washroom and the seating.
    box(272, 240, 776, 270),
    box(272, 240, 301, 440),
    box(352, 240, 776, 330),
    box(408, 326, 678, 353),
    box(490, 162, 616, 244),
    box(664, 166, 680, 244),
    shape([272, 338], [354, 338], [354, 383], [306, 434], [272, 434]),
    box(738, 240, 776, 378),
    // The left wing.
    shape([272, 415], [306, 434], [258, 487], [427, 654], [462, 654], [484, 675], [484, 700], [426, 700], [205, 482]),
    // The right wing.
    shape([600, 700], [600, 676], [628, 651], [650, 651], [823, 479], [784, 434], [738, 378], [776, 364], [876, 478], [853, 496], [646, 698]),
    // The lift lobby and the entrance hall.
    shape([474, 700], [484, 672], [606, 669], [612, 700], [612, 800], [594, 820], [490, 820], [474, 804]),
    // Landings at the edge of the courtyard: beside the seating, and on both sides of the lift.
    box(520, 345, 566, 366),
    shape([470, 594], [518, 594], [518, 680], [492, 680], [488, 670], [450, 631]),
    shape([577, 594], [618, 594], [638, 630], [600, 667], [598, 680], [577, 680]),
  ]),
  // Block 8A.
  box(740, 336, 1264, 365),
  box(965, 296, 1034, 340),
  box(935, 336, 1026, 418),
  shape([932, 413], [1068, 413], [1120, 470], [1064, 528], [934, 528], [879, 478]),
];

/** Walls that belong to no room, as lines through their corners. */
export const LOOSE_WALLS: readonly Shape[] = [
  ...inBothBlocks([
    // Round the entrance at the top and the seating.
    shape([487, 158], [525, 157]),
    shape([562, 156], [619, 155]),
    shape([777, 238], [779, 258]),
    shape([308, 436], [358, 385], [358, 334], [405, 334], [405, 357], [519, 357]),
    shape([567, 357], [682, 357], [682, 334], [734, 334], [734, 379], [784, 434]),
    // Beside the lift, and round the entrance hall.
    shape([446, 634], [486, 671]),
    shape([604, 671], [645, 634]),
    shape([472, 806], [489, 823], [525, 822]),
    shape([562, 822], [595, 822], [613, 802]),
    shape([205, 482], [228, 507]),
    shape([853, 497], [877, 478]),
  ]),
  shape([963, 291], [982, 291]),
  shape([1018, 291], [1036, 291]),
  shape([877, 477], [928, 530], [976, 530]),
  shape([1014, 530], [1066, 530], [1122, 470]),
];
/** The ways out of the building. All locked until 5 PM. */
export const GLASS_DOORS: readonly Shape[] = [
  ...inBothBlocks([shape([525, 157], [562, 156]), shape([661, 160], [683, 164]), shape([525, 822], [562, 822])]),
  shape([982, 291], [1018, 291]),
  shape([976, 530], [1014, 530]),
];

/** Only on the ground floor. Upstairs these are open to the ground. */
export const COURTYARDS: readonly Shape[] = inBothBlocks([
  shape([362, 338], [401, 338], [401, 361], [685, 361], [685, 338], [730, 338], [730, 380], [775, 433], [611, 597], [479, 599], [315, 436], [362, 389]),
]);
/** Corridors shut for repairs, to make the way across longer. */
export const SHUTTERS: Readonly<Record<Floor, readonly Shape[]>> = {
  0: [],
  1: [box(494, 156, 504, 356).map(mirror)], // beside class A in Block 5
  2: [],
};

interface Area {
  readonly shape: Shape;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
const area = (corners: Shape): Area => ({
  shape: corners,
  left: Math.min(...corners.map(({ x }) => x)),
  right: Math.max(...corners.map(({ x }) => x)),
  top: Math.min(...corners.map(({ y }) => y)),
  bottom: Math.max(...corners.map(({ y }) => y)),
});

/** The stairs in the middle of Block 8A stand inside a walkable area. */
const SOLID = ['8A-STAIRS-UP-W', '8A-STAIRS-UP-E'].map((id) => area(roomNamed(id).shape));
const UPSTAIRS = CORRIDORS.map(area);
const OPEN: Readonly<Record<Floor, readonly Area[]>> = {
  0: [...UPSTAIRS, ...COURTYARDS.map(area)],
  1: UPSTAIRS,
  2: UPSTAIRS,
};
const SHUT: Readonly<Record<Floor, readonly Area[]>> = {
  0: [...SOLID, ...SHUTTERS[0].map(area)],
  1: [...SOLID, ...SHUTTERS[1].map(area)],
  2: [...SOLID, ...SHUTTERS[2].map(area)],
};

function isInside(x: number, y: number, { shape: corners, left, right, top, bottom }: Area): boolean {
  return x >= left && x <= right && y >= top && y <= bottom && contains(corners, x, y);
}

export function contains(corners: Shape, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const a = corners[i]!;
    const b = corners[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Whether this spot is a place to walk, and not a wall or a room. */
export function isOpen(floor: Floor, x: number, y: number): boolean {
  return OPEN[floor].some((each) => isInside(x, y, each)) && !SHUT[floor].some((each) => isInside(x, y, each));
}

const RIM = Array.from({ length: 16 }, (_, index) => ({
  x: Math.cos((index * Math.PI) / 8),
  y: Math.sin((index * Math.PI) / 8),
}));

/** Whether someone this wide fits here. */
export function fits(floor: Floor, x: number, y: number, radius: number): boolean {
  return isOpen(floor, x, y) && RIM.every((side) => isOpen(floor, x + side.x * radius, y + side.y * radius));
}

/** Smaller than the thinnest wall. */
const LOOK_STEP = 4;

/** How far someone at `from` can see in a direction before a wall, up to `most`. */
export function seeUntil(floor: Floor, from: Point, angle: number, most: number): number {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  for (let far = LOOK_STEP; far < most; far += LOOK_STEP) {
    if (!isOpen(floor, from.x + x * far, from.y + y * far)) return far - LOOK_STEP;
  }
  return most;
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether nothing stands between two spots. */
export function canSee(floor: Floor, from: Point, to: Point): boolean {
  const far = distance(from, to);
  return seeUntil(floor, from, Math.atan2(to.y - from.y, to.x - from.x), far) >= far;
}

// ---- Finding the way ----

const CELL = 6;
const COLUMNS = Math.ceil(PLAN.width / CELL);
const ROWS = Math.ceil(PLAN.height / CELL);
/** Straight and diagonal steps cost 5 and 7, which is close enough to 1 and 1.41. */
const STEPS = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]] as const;
const FAR_AWAY = 0xffff;
/** A little wider than the player, so that the way keeps off the walls. */
const WALKER = 8;

const cellOf = ({ x, y }: Point): number => Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL);
const centreOf = (cell: number): Point => ({
  x: ((cell % COLUMNS) + 0.5) * CELL,
  y: (Math.floor(cell / COLUMNS) + 0.5) * CELL,
});

const floorCells = new Map<Floor, Uint8Array>();
function openCells(floor: Floor): Uint8Array {
  const known = floorCells.get(floor);
  if (known) return known;
  const cells = new Uint8Array(COLUMNS * ROWS);
  for (let cell = 0; cell < cells.length; cell++) {
    const { x, y } = centreOf(cell);
    if (fits(floor, x, y, WALKER)) cells[cell] = 1;
  }
  floorCells.set(floor, cells);
  return cells;
}

/** The walking distance from everywhere on a floor to one spot. */
export interface Way {
  readonly floor: Floor;
  readonly to: Point;
  readonly steps: Uint16Array;
}

const ways = new Map<string, Way>();

/** Works out the way to a spot from everywhere. Remembered, because most spots are used again and again. */
export function wayTo(floor: Floor, to: Point, isRemembered = true): Way {
  const name = `${floor}:${to.x}:${to.y}`;
  const known = ways.get(name);
  if (known) return known;

  const open = openCells(floor);
  const steps = new Uint16Array(open.length).fill(FAR_AWAY);
  const start = nearestCell(cellOf(to), (cell) => open[cell] === 1);
  steps[start] = 0;
  // Cells wait in the list for their distance, so the nearest are always handled first.
  const waiting: number[][] = [[start]];
  for (let cost = 0; cost < waiting.length; cost++) {
    for (const cell of waiting[cost] ?? []) {
      if (steps[cell] !== cost) continue;
      for (const [right, down, extra] of STEPS) {
        const next = cell + right + down * COLUMNS;
        if (open[next] !== 1 || steps[next]! <= cost + extra) continue;
        steps[next] = cost + extra;
        (waiting[cost + extra] ??= []).push(next);
      }
    }
  }
  const way = { floor, to, steps };
  if (isRemembered) ways.set(name, way);
  return way;
}

function nearestCell(cell: number, isGood: (cell: number) => boolean): number {
  const near = findCell(cell, isGood);
  if (near === undefined) throw new Error(`Nobody can walk near ${JSON.stringify(centreOf(cell))}`);
  return near;
}

/** Looks in wider and wider squares, for spots that are close to a wall. */
function findCell(cell: number, isGood: (cell: number) => boolean): number | undefined {
  for (let reach = 0; reach < 8; reach++) {
    for (let down = -reach; down <= reach; down++) {
      for (let right = -reach; right <= reach; right++) {
        const near = cell + right + down * COLUMNS;
        if (Math.max(Math.abs(right), Math.abs(down)) === reach && isGood(near)) return near;
      }
    }
  }
  return undefined;
}

/** How far it is to walk, or Infinity if there is no way. */
export function walkingDistance({ steps }: Way, from: Point): number {
  const cell = findCell(cellOf(from), (near) => steps[near]! < FAR_AWAY);
  return cell === undefined ? Infinity : (steps[cell]! / 5) * CELL;
}

/** A spot a little further along the way. */
export function nextSpot(way: Way, from: Point, cellsAhead: number): Point {
  let cell = nearestCell(cellOf(from), (near) => way.steps[near] !== FAR_AWAY);
  for (let taken = 0; taken < cellsAhead; taken++) {
    let best = cell;
    for (const [right, down] of STEPS) {
      const next = cell + right + down * COLUMNS;
      if (way.steps[next]! < way.steps[best]!) best = next;
    }
    if (best === cell) return way.to;
    cell = best;
  }
  return centreOf(cell);
}
