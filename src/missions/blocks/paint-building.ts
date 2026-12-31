// Paints the building in the same warm afternoon light as the campus, from the left. Walls stand up, so it looks solid.

import Phaser from 'phaser';
import { TREE, paintPineTree, paintRoundTree } from '../../core/hub-paint';
import { ball, box, fade, inside, line, oval, shape as fillCorners, type Spot } from '../../core/ink';
import { COLOURS, FONTS, css, mix } from '../../core/look';
import type { Ink } from '../../core/picture';
import { DESK, INTERIORS, type Interior } from './interior';
import { paintCobweb, paintSkeleton, paintSpookyBoard, paintSpookyTeacher } from './spooky-pictures';
import { CORRIDORS, COURTYARDS, PLAN, ROOMS, type Point, type Room, type RoomKind, type Shape } from './map';
import { WALL, WALLS, isIndoors, isOpenDoorway, solidOf, visibleSides, type Edge, type Wall } from './walls';

/** The same picture every time. */
const sameEveryTime = (name: string) => new Phaser.Math.RandomDataGenerator([name]);

const PLASTER = 0xf6e6c2;
const PLASTER_FOOT = 0xdcbf8b;
const BRICK = 0xc27a52;
const PLINTH = 0x5b706c;
const GLASS = 0x8fd0cf;
const WOOD = 0xb0683d;

const FLOORS: Record<RoomKind, readonly [light: string, dark: string]> = {
  class: ['#e3bd86', '#d8ae74'],
  lab: ['#c5dcda', '#b4cfce'],
  office: ['#bfa7c9', '#b399bf'],
  wc: ['#d3ece3', '#bcdcd1'],
  stairs: ['#d9c7a3', '#cdb98f'],
  lift: ['#9fb2b3', '#8fa3a5'],
  well: ['#25444a', '#1d383d'],
};

// ---- Helpers ----

/** Shapes that go round the same way add up when they overlap. Otherwise the overlap would be a hole. */
function clockwise(shape: Shape): Shape {
  let turn = 0;
  shape.forEach((a, index) => {
    const b = shape[(index + 1) % shape.length]!;
    turn += a.x * b.y - b.x * a.y;
  });
  return turn >= 0 ? shape : [...shape].reverse();
}

const cornersOf = (shape: Shape): Spot[] => shape.map(({ x, y }): Spot => [x, y]);
const raised = (shape: Shape, by: number): Shape => shape.map(({ x, y }) => ({ x, y: y - by }));
/** Darker below a `light` of 1. */
const lit = (colour: number, light: number) => mix(colour, 0x1b2438, 1 - light);

function trace(ink: Ink, shapes: readonly Shape[]): void {
  for (const shape of shapes) {
    shape.forEach(({ x, y }, index) => (index === 0 ? ink.moveTo(x, y) : ink.lineTo(x, y)));
    ink.closePath();
  }
}

export interface Bounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
const EVERYWHERE: Bounds = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
const boundsOf = (shape: Shape): Bounds => ({
  left: Math.min(...shape.map(({ x }) => x)),
  right: Math.max(...shape.map(({ x }) => x)),
  top: Math.min(...shape.map(({ y }) => y)),
  bottom: Math.max(...shape.map(({ y }) => y)),
});
/** Whether something is close enough to this part of the picture to be worth painting. */
const isNear = (a: Bounds, b: Bounds, spare = 40): boolean =>
  a.left < b.right + spare && a.right > b.left - spare && a.top < b.bottom + spare && a.bottom > b.top - spare;

/** Something that stands on the floor. Things further down the picture are painted later. */
interface Standing {
  readonly y: number;
  readonly near: Bounds;
  readonly paint: (ink: Ink) => void;
}

// ---- The whole picture ----

/** Who is in the classrooms. */
export type Crowd = 'students' | 'skeletons';

/** Paints the part of the building and garden inside these bounds. */
export function paintBuilding(ink: Ink, part: Bounds = EVERYWHERE, crowd: Crowd = 'students'): void {
  paintGarden(ink, part);
  paintGroundShadow(ink);
  paintCorridors(ink, part);
  for (const shape of COURTYARDS) if (isNear(boundsOf(shape), part)) paintCourtyard(ink, shape);
  for (const room of ROOMS) if (isNear(boundsOf(room.shape), part)) paintRoomFloor(ink, room);
  paintWallShadows(ink, part);

  if (crowd === 'skeletons') paintNeglect(ink, part);

  const standing = [...wallSides(), ...furniture(crowd)].filter(({ near }) => isNear(near, part));
  for (const { paint } of standing.sort((a, b) => a.y - b.y)) paint(ink);
  for (const wall of WALLS) if (isNear(boundsOf([wall.from, wall.to]), part)) paintWallTop(ink, wall);
  for (const room of ROOMS) if (isNear(boundsOf(room.shape), part)) paintDoor(ink, room);
  for (const tree of GARDEN_TREES) if (isNear(boundsOf([tree]), part, 90)) paintTree(ink, tree);
}

// ---- Outside ----

interface Tree extends Point {
  readonly isPine: boolean;
  readonly size: number;
}

/** Paths from every way out of the building. */
const GARDEN_PATHS: readonly Bounds[] = [
  { left: 523, right: 564, top: -20, bottom: 160 },
  { left: 523, right: 564, top: 818, bottom: 920 },
  { left: 1440, right: 1481, top: -20, bottom: 145 },
  { left: 1440, right: 1481, top: 803, bottom: 920 },
  { left: 980, right: 1020, top: -20, bottom: 294 },
  { left: 975, right: 1015, top: 526, bottom: 920 },
  { left: -20, right: 2020, top: 70, bottom: 104 },
  { left: -20, right: 2020, top: 858, bottom: 890 },
];
const isOnPath = ({ x, y }: Point, spare: number): boolean =>
  GARDEN_PATHS.some(({ left, right, top, bottom }) => x > left - spare && x < right + spare && y > top - spare && y < bottom + spare);

const GARDEN_TREES: readonly Tree[] = plantTrees();
function plantTrees(): Tree[] {
  const random = sameEveryTime('blocks-trees');
  const trees: Tree[] = [];
  for (let attempt = 0; attempt < 1500; attempt++) {
    const tree = { x: random.between(10, PLAN.width - 10), y: random.between(50, PLAN.height + 20), isPine: random.frac() < 0.3, size: random.realInRange(0.42, 0.56) };
    const isClear = [[0, 0], [-24, 4], [24, 4], [0, 22], [0, -26], [-18, -50], [18, -50], [0, -62]].every(([right, down]) => !isIndoors(tree.x + right!, tree.y + down!));
    if (isClear && !isOnPath(tree, 14) && trees.every(({ x, y }) => Math.hypot(x - tree.x, y - tree.y) > 40)) trees.push(tree);
  }
  return trees.sort((a, b) => a.y - b.y);
}

function paintGarden(ink: Ink, part: Bounds): void {
  const random = sameEveryTime('blocks-garden');
  box(ink, fade(ink, [0, 0], [0, PLAN.height], '#5d9a5f', '#417f55'), -20, -20, PLAN.width + 40, PLAN.height + 60);
  for (let patch = 0; patch < 260; patch++) {
    const colour = random.pick(['rgba(124,178,104,.25)', 'rgba(38,98,72,.18)']);
    oval(ink, colour, random.between(0, PLAN.width), random.between(0, PLAN.height), random.between(16, 60), random.between(8, 26));
  }
  for (let blade = 0; blade < 2200; blade++) {
    const [x, y] = [random.between(0, PLAN.width), random.between(0, PLAN.height)];
    if (isNear({ left: x, right: x, top: y, bottom: y }, part, 4)) line(ink, random.pick(['rgba(160,205,120,.5)', 'rgba(35,90,65,.45)']), 0.8, [x, y], [x + 1, y - 2.6]);
  }
  for (const [spare, colour] of [[5, 'rgba(20,60,45,.35)'], [3, '#b98c5a']] as const) {
    for (const { left, right, top, bottom } of GARDEN_PATHS) box(ink, colour, left - spare, top - spare, right - left + spare * 2, bottom - top + spare * 2, spare);
  }
  inside(ink, () => { for (const { left, right, top, bottom } of GARDEN_PATHS) ink.rect(left, top, right - left, bottom - top); }, () => paintSlabs(ink, part, 12, '#f1deb4', '#e8d1a0'));
  for (const { x, y, size } of GARDEN_TREES) oval(ink, 'rgba(20,48,52,.32)', x + 15 * size * 2, y + 1, 34 * size, 11 * size, 0.25);
}

function paintTree(ink: Ink, { x, y, isPine, size }: Tree): void {
  ink.save();
  ink.translate(x - (TREE.width * size) / 2, y - TREE.height * size);
  ink.scale(size, size);
  (isPine ? paintPineTree : paintRoundTree)(ink);
  ink.restore();
}

/** Square tiles with a lit edge, wherever the ink may go. */
function paintSlabs(ink: Ink, part: Bounds, size: number, light: string, dark: string): void {
  const from = (edge: number, least: number) => Math.floor(Math.max(least, edge) / size) * size;
  for (let x = from(part.left - 10, -24); x < Math.min(PLAN.width + 24, part.right + 10); x += size) {
    for (let y = from(part.top - 10, -24); y < Math.min(PLAN.height + 24, part.bottom + 10); y += size) {
      box(ink, Math.round((x + y) / size) % 2 ? light : dark, x, y, size, size);
      box(ink, 'rgba(255,255,255,.3)', x, y, size, 0.9);
      box(ink, 'rgba(120,85,50,.2)', x, y + size - 0.5, size, 0.5);
      box(ink, 'rgba(120,85,50,.2)', x + size - 0.5, y, 0.5, size);
    }
  }
}

function paintGroundShadow(ink: Ink): void {
  ink.fillStyle = 'rgba(20,48,52,.34)';
  ink.save();
  ink.translate(13, 9);
  ink.beginPath();
  trace(ink, [...ROOMS.map(({ shape }) => shape), ...CORRIDORS].map(clockwise));
  ink.fill();
  ink.restore();
}

// ---- Floors ----

function paintRoomFloor(ink: Ink, { kind, shape, door }: Room): void {
  const [light, dark] = FLOORS[kind];
  const bounds = boundsOf(shape);
  inside(ink, () => trace(ink, [shape]), () => {
    if (kind === 'class') {
      box(ink, light, bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
      for (let y = bounds.top; y < bounds.bottom; y += 7) {
        box(ink, 'rgba(120,70,35,.16)', bounds.left, y, bounds.right - bounds.left, 0.7);
        for (let x = bounds.left + ((y * 13) % 26); x < bounds.right; x += 26) box(ink, 'rgba(120,70,35,.16)', x, y, 0.7, 7);
      }
    } else if (kind === 'well') {
      box(ink, fade(ink, [bounds.left, bounds.top], [bounds.right, bounds.bottom], light, '#0e2226'), bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
    } else {
      paintSlabs(ink, bounds, kind === 'wc' ? 6 : 11, light, dark);
    }
    // Sunlight falls through the windows.
    if (kind === 'class' || kind === 'lab') {
      for (let x = bounds.left - 60; x < bounds.right; x += 46) {
        fillCorners(ink, 'rgba(255,240,190,.2)', [x, bounds.top], [x + 17, bounds.top], [x + 75, bounds.bottom], [x + 52, bounds.bottom]);
      }
    }
    if (kind === 'stairs' && door) paintStairs(ink, shape, door.out);
  });
}

/** Steps that get lighter as they go up, away from the door. */
function paintStairs(ink: Ink, shape: Shape, out: Point): void {
  const { left, right, top, bottom } = boundsOf(shape);
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  ink.save();
  ink.translate(middle.x, middle.y);
  // Steps cross the way in, and the biggest staircases go up the screen.
  const isTall = bottom - top > 60 && Math.abs(out.y) < 0.1;
  ink.rotate(isTall ? -Math.PI / 2 : Math.atan2(-out.y, -out.x));
  const reach = Math.hypot(right - left, bottom - top) / 2;
  const steps = 13;
  for (let step = 0; step < steps; step++) {
    const x = -reach + (step * reach * 2) / steps;
    const size = (reach * 2) / steps;
    box(ink, mix(0xb99a6b, 0xfff1cf, step / steps), x, -reach, size, reach * 2);
    box(ink, 'rgba(255,255,255,.55)', x, -reach, size * 0.22, reach * 2);
    box(ink, 'rgba(70,45,25,.34)', x + size * 0.82, -reach, size * 0.18, reach * 2);
  }
  ink.restore();
}

function paintCourtyard(ink: Ink, shape: Shape): void {
  const { left, right, top, bottom } = boundsOf(shape);
  const random = sameEveryTime(`blocks-courtyard-${Math.round(left)}`);
  const middle = left < 1000 ? 543 : 1461;
  inside(ink, () => trace(ink, [shape]), () => {
    box(ink, fade(ink, [0, top], [0, bottom], '#6fae68', '#4b8c5b'), left, top, right - left, bottom - top);
    for (let stripe = 0; stripe * 30 < right - left; stripe += 2) box(ink, 'rgba(255,255,210,.07)', left + stripe * 30, top, 30, bottom - top);
    for (let blade = 0; blade < 420; blade++) {
      const [x, y] = [random.between(left, right), random.between(top, bottom)];
      line(ink, random.pick(['rgba(175,220,130,.6)', 'rgba(35,90,65,.4)']), 0.8, [x, y], [x + 1, y - 2.8]);
    }
    // The path from the seating to the lift, which splits in two.
    const split = bottom - 46;
    const path = (): void => {
      ink.rect(middle - 12, top - 5, 24, split - top + 12);
      ink.moveTo(middle - 12, split - 14);
      for (const [x, y] of [[middle - 52, split + 8], [middle - 52, bottom + 9], [middle - 28, bottom + 9], [middle - 28, split + 22], [middle, split + 7], [middle + 28, split + 22], [middle + 28, bottom + 9], [middle + 52, bottom + 9], [middle + 52, split + 8], [middle + 12, split - 14]] as const) ink.lineTo(x, y);
      ink.closePath();
    };
    ink.beginPath();
    path();
    ink.strokeStyle = '#a57d50';
    ink.lineWidth = 4;
    ink.stroke();
    inside(ink, path, () => paintSlabs(ink, { left, right, top, bottom }, 12, '#f1deb4', '#e8d1a0'));
    for (const side of [-1, 1]) {
      for (let y = top + 34; y < split - 20; y += 44) paintFlowers(ink, middle + side * 24, y);
    }
  });
}

function paintFlowers(ink: Ink, x: number, y: number): void {
  oval(ink, 'rgba(20,50,40,.3)', x + 3, y + 5, 10, 4);
  for (const across of [-6, 0, 6]) ball(ink, x + across, y, 5.2, '#8cc06c', '#336f4a');
  for (let flower = 0; flower < 6; flower++) oval(ink, flower % 2 ? css(COLOURS.yellow) : '#ff8d73', x - 8 + flower * 3.2, y - 2.4 + (flower % 3) * 2, 1.2);
}

/** Floor under walls and in corners, where nobody can walk. */
const CORNERS: readonly Shape[] = [
  [{ x: 918, y: 362 }, { x: 940, y: 362 }, { x: 940, y: 422 }, { x: 918, y: 422 }],
  // Doorways, between the floors on both sides.
  ...ROOMS.filter(isOpenDoorway).map(({ door }): Shape => {
    const { x, y, out } = door!;
    return ([[-9, -7], [9, -7], [9, 7], [-9, 7]] as const).map(([side, deep]) => ({ x: x + out.x * deep - out.y * side, y: y + out.y * deep + out.x * side }));
  }),
  ...[false, true].flatMap((isMirrored) => {
  const flip = (x: number) => (isMirrored ? 2004 - x : x);
  const up = isMirrored ? 15 : 0;
  const patch = (...corners: Spot[]): Shape => corners.map(([x, y]) => ({ x: flip(x), y: y - up }));
  return [
    patch([510, 588], [585, 588], [585, 686], [510, 686]),
    patch([420, 645], [446, 632], [490, 676], [440, 690]),
    patch([600, 676], [646, 632], [662, 650], [630, 690]),
    patch([296, 262], [360, 262], [360, 345], [296, 345]),
    patch([772, 236], [784, 236], [784, 372], [772, 372]),
    patch([350, 326], [362, 330], [362, 386], [350, 384]),
    patch([732, 330], [742, 326], [742, 382], [732, 380]),
  ];
  }),
];

function paintCorridors(ink: Ink, part: Bounds): void {
  inside(ink, () => trace(ink, [...CORRIDORS, ...CORNERS].map(clockwise)), () => {
    paintSlabs(ink, part, 14, '#f4e7c9', '#ecdbb6');
    for (const [left, top] of SEATING) box(ink, 'rgba(120,168,110,.32)', left, top, 154, 58, 6);
  });
}

const SEATING = [[362, 271], [574, 271], [1276, 256], [1488, 256]] as const;

// ---- Walls ----

function paintWallShadows(ink: Ink, part: Bounds): void {
  const floors = [...ROOMS.map(({ shape }) => shape), ...CORRIDORS, ...COURTYARDS].map(clockwise);
  inside(ink, () => trace(ink, floors), () => {
    ink.fillStyle = 'rgba(60,40,45,.17)';
    ink.beginPath();
    for (const wall of WALLS) {
      if (!isNear(boundsOf([wall.from, wall.to]), part)) continue;
      const { top } = solidOf(wall);
      for (const [x, y] of [[4, 3], [8, 6]] as const) trace(ink, [top.map((corner) => ({ x: corner.x + x, y: corner.y + y }))]);
    }
    ink.fill();
  });
}

/** Turns the ink so that 0,0 is the top left of a wall's side: x goes along it, and y goes down. */
function onSide(ink: Ink, { from, to }: Edge, tall: number, paint: (length: number) => void): void {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  ink.save();
  ink.transform((to.x - from.x) / length, (to.y - from.y) / length, 0, 1, from.x, from.y - tall);
  paint(length);
  ink.restore();
}

function wallSides(): Standing[] {
  return WALLS.map((wall) => {
    const corners = [wall.from, wall.to];
    return { y: Math.max(wall.from.y, wall.to.y) - 2, near: boundsOf(corners), paint: (ink) => paintWallSides(ink, wall) };
  });
}

function paintWallSides(ink: Ink, wall: Wall): void {
  for (const side of solidOf(wall).sides) {
    onSide(ink, side, WALL.tall, (length) => {
      if (wall.kind === 'glass') return paintGlass(ink, length);
      const light = 0.74 + side.light * 0.26;
      box(ink, fade(ink, [0, 0], [0, WALL.tall], lit(PLASTER, light), lit(PLASTER_FOOT, light)), -0.2, 0, length + 0.4, WALL.tall + 0.4);
      box(ink, lit(PLINTH, light), -0.2, WALL.tall - 3.4, length + 0.4, 3.8);
      box(ink, 'rgba(70,40,20,.2)', 0, 0, length, 1.6);
      if (length > 24) decorate(ink, wall, length, light);
    });
  }
}

/** Windows on the outside, and things nobody reads on the inside. */
function decorate(ink: Ink, { isOutside, from }: Wall, length: number, light: number): void {
  const count = Math.floor((length - 6) / (isOutside ? 15 : 34));
  for (let number = 0; number < count; number++) {
    const x = ((number + 0.5) * length) / count;
    if (isOutside) {
      box(ink, lit(0x3b4a4a, light), x - 4.3, 2.6, 8.6, 7.2, 0.6);
      box(ink, fade(ink, [0, 3], [0, 9], lit(0xfff0b8, light), lit(0x7fb08a, light)), x - 3.5, 3.3, 7, 5.8, 0.3);
      box(ink, lit(0x3b4a4a, light), x - 0.35, 3.3, 0.7, 5.8);
      box(ink, lit(0xfff8e4, light), x - 5, 9.8, 10, 1);
    } else if ((Math.round(from.x) + number) % 3 !== 0) {
      box(ink, lit(WOOD, light), x - 6, 2.4, 12, 7.4, 0.6);
      box(ink, lit(0x2f7a63, light), x - 5.2, 3.2, 10.4, 5.8);
      for (const [at, colour] of [[-3.6, COLOURS.cream], [-0.4, COLOURS.yellow], [2.4, COLOURS.coral]] as const) box(ink, lit(colour, light), x + at, 3.9 + (at > 0 ? 0.7 : 0), 2.3, 3);
    }
  }
}

function paintGlass(ink: Ink, length: number): void {
  box(ink, '#3b4a4a', 0, 0, length, WALL.tall);
  for (const [start, width] of [[1, length / 2 - 1.6], [length / 2 + 0.6, length / 2 - 1.6]] as const) {
    box(ink, fade(ink, [0, 1], [0, WALL.tall], css(GLASS), '#4f9296'), start, 1.2, width, WALL.tall - 2);
    fillCorners(ink, 'rgba(255,255,255,.4)', [start + 2, 1.2], [start + 6, 1.2], [start + 3, WALL.tall - 1], [start, WALL.tall - 1]);
  }
  // Nobody leaves before 5 PM.
  oval(ink, css(COLOURS.yellow), length / 2, WALL.tall * 0.58, 2.1);
  oval(ink, '#3b4a4a', length / 2, WALL.tall * 0.58, 0.7);
}

function paintWallTop(ink: Ink, wall: Wall): void {
  const { top } = solidOf(wall);
  fillCorners(ink, wall.kind === 'glass' ? '#4b5d5d' : mix(BRICK, 0xffffff, 0.05), ...cornersOf(raised(top, WALL.tall)));
  if (wall.kind === 'glass') return;
  // A thin line of light along the middle.
  const { from, to } = wall;
  ink.lineCap = 'butt';
  line(ink, 'rgba(255,225,180,.4)', 1.1, [from.x - 0.6, from.y - WALL.tall - 0.7], [to.x - 0.6, to.y - WALL.tall - 0.7]);
}

/** One wall by itself, exactly as it looks in the whole picture. For drawing over anyone who walks behind it. */
export function paintOneWall(ink: Ink, wall: Wall): void {
  const { top, sides } = solidOf(wall);
  const outline = [raised(top, WALL.tall), ...sides.map(({ from, to }): Shape => [from, to, ...raised([to, from], WALL.tall)])];
  const near = WALLS.filter((other) => isNear(boundsOf([other.from, other.to]), boundsOfWall(wall), 6));
  inside(ink, () => trace(ink, outline.map(clockwise)), () => {
    for (const other of [...near].sort((a, b) => Math.max(a.from.y, a.to.y) - Math.max(b.from.y, b.to.y))) paintWallSides(ink, other);
    for (const other of near) paintWallTop(ink, other);
    for (const room of ROOMS) if (isNear(boundsOf(room.shape), boundsOfWall(wall), 10)) paintDoor(ink, room);
  });
}
/** The part of the picture that `paintOneWall` needs. */
export function boundsOfWall(wall: Wall): Bounds {
  const { left, right, top, bottom } = boundsOf(solidOf(wall).top);
  return { left: left - 1, right: right + 1, top: top - WALL.tall - 1, bottom: bottom + 1 };
}

// ---- Doors ----

function paintDoor(ink: Ink, room: Room): void {
  const { door, kind, letter } = room;
  if (!door) return;
  if (kind === 'office' || kind === 'lift') return paintShutDoor(ink, room);
  if (!isOpenDoorway(room)) return;

  // A mat in the doorway.
  const [x, y] = [door.x + door.out.x * 6, door.y + door.out.y * 6];
  ink.save();
  ink.translate(x, y);
  ink.rotate(Math.atan2(door.out.y, door.out.x) - Math.PI / 2);
  const half = kind === 'stairs' ? 11 : 8;
  box(ink, 'rgba(30,20,20,.2)', -half + 0.7, -2.6, half * 2, 7, 1);
  box(ink, kind === 'stairs' ? css(COLOURS.yellow) : '#2f8f78', -half, -3.4, half * 2, 7, 1);
  box(ink, 'rgba(255,255,255,.28)', -half + 1.2, -2.2, half * 2 - 2.4, 4.6, 0.6);
  ink.restore();
  if (kind !== 'stairs') hangSign(ink, door, letter ?? (kind === 'wc' ? 'WC' : kind === 'lab' ? 'LAB' : 'CLASS'), COLOURS.mint);
}

function paintShutDoor(ink: Ink, { door, kind, letter }: Room): void {
  if (!door) return;
  if (door.out.y > 0.5) {
    const [left, top] = [door.x - 7, door.y + 2.5 - WALL.tall + 1.8];
    const isLift = kind === 'lift';
    box(ink, '#3b2a22', left - 0.8, top - 0.8, 15.6, WALL.tall - 1, 0.6);
    box(ink, isLift ? '#b8c7c7' : '#8e5230', left, top, 6.8, WALL.tall - 1.8);
    box(ink, isLift ? '#a3b5b5' : '#7d4527', left + 7.2, top, 6.8, WALL.tall - 1.8);
    if (!isLift) for (const x of [5.4, 8]) box(ink, css(COLOURS.yellow), left + x, top + 6, 0.8, 1.6);
  } else {
    box(ink, '#7d4527', door.x - 8, door.y - WALL.tall - 2.5, 16, 5, 0.6);
  }
  hangSign(ink, door, kind === 'lift' ? 'LIFT' : letter ? `${letter} STAFF` : 'STAFF', COLOURS.coral);
}

/** A little board over the door, like the ones on the campus. */
function hangSign(ink: Ink, door: Point & { readonly out: Point }, words: string, colour: number): void {
  const size = words.length === 1 ? 9 : 6;
  ink.font = `${size}px ${FONTS.heading}`;
  const width = Math.max(14, ink.measureText(words).width + 6);
  const [x, y] = [door.x, door.y - WALL.tall - 5.5];
  box(ink, 'rgba(40,25,20,.3)', x - width / 2 + 1, y - 4.6, width, 10.6, 1.6);
  box(ink, css(COLOURS.sign), x - width / 2, y - 5.4, width, 10.4, 1.6);
  box(ink, css(colour), x - width / 2, y + 3.8, width, 1.2, 0.6);
  ink.fillStyle = css(COLOURS.cream);
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillText(words, x - 0.3, y - 0.4);
}

// ---- Furniture and people ----

const SHIRTS = ['#ff7d5c', '#2f7f86', '#f4efe0', '#ffcb40', '#7d5ba6', '#5b8bb5', '#d6798f', '#6fae68'] as const;
const SKINS = ['#e8b48c', '#d99a6c', '#c98a5e', '#b87a50'] as const;

const everything = new Map<Crowd, readonly Standing[]>();
function furniture(crowd: Crowd): readonly Standing[] {
  const known = everything.get(crowd);
  if (known) return known;
  const isSpooky = crowd === 'skeletons';
  const person = isSpooky ? paintSkeleton : paintStudent;
  const things = [
    ...[...INTERIORS.values()].flatMap((interior) => classFurniture(interior, isSpooky, person)),
    ...corridorFurniture(person),
    ...officeFurniture(person),
  ];
  everything.set(crowd, things);
  return things;
}
type PaintPerson = typeof paintStudent;

/** Cracks in the floor and cobwebs in the corners. */
function paintNeglect(ink: Ink, part: Bounds): void {
  for (const { kind, shape: corners } of ROOMS) {
    if ((kind !== 'class' && kind !== 'lab') || !isNear(boundsOf(corners), part)) continue;
    const { left, right, top, bottom } = boundsOf(corners);
    const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
    corners.forEach(({ x, y }, index) => {
      if (index % 2 === 0) paintCobweb(ink, x, y, Math.sign(middle.x - x) || 1, Math.sign(middle.y - y) || 1);
    });
  }
  const random = sameEveryTime('blocks-cracks');
  inside(ink, () => trace(ink, CORRIDORS.map(clockwise)), () => {
    for (let crack = 0; crack < 90; crack++) {
      let [x, y] = [random.between(200, 1810), random.between(150, 820)];
      const spots: Spot[] = [[x, y]];
      for (let bend = 0; bend < 4; bend++) spots.push([(x += random.between(-7, 9)), (y += random.between(-5, 6))]);
      line(ink, 'rgba(60,45,60,.45)', 0.7, ...spots);
    }
  });
}

const at = (x: number, y: number, paint: (ink: Ink) => void, reach = 20): Standing => ({
  y,
  near: { left: x - reach, right: x + reach, top: y - reach, bottom: y + reach },
  paint,
});

function classFurniture({ room, inwards, desks, seat, teacher }: Interior, isSpooky: boolean, paintPerson: PaintPerson): Standing[] {
  const turn = Math.atan2(inwards.y, inwards.x) + Math.PI / 2;
  const things: Standing[] = [at(seat.x, seat.y + 1, (ink) => room.kind !== 'wc' && paintDesk(ink, seat, turn, room.kind === 'lab'))];
  desks.forEach((desk, index) => {
    things.push(at(desk.x, desk.y, (ink) => paintDesk(ink, desk, turn, room.kind === 'lab')));
    if (!desk.isTaken) return;
    // They sit on the side nearer the door, looking at the teacher.
    const [x, y] = [desk.x - inwards.x * 6, desk.y - inwards.y * 6];
    things.push(at(x, y + (inwards.y < 0 ? 1 : -1), (ink) => paintPerson(ink, x, y, index + room.id.length * 3 + Math.round(room.door.x), inwards.y < -0.1)));
  });
  if (teacher) {
    const look = Math.round(room.door.x);
    things.push(at(teacher.x, teacher.y, (ink) => (isSpooky ? paintSpookyTeacher(ink, teacher.x, teacher.y, look) : paintTeacher(ink, teacher, look))));
    const board = { x: teacher.x + inwards.x * 5.5, y: teacher.y + inwards.y * 5.5 };
    if (inwards.y < -0.9) things.push(at(board.x, board.y - 3, (ink) => (isSpooky ? paintSpookyBoard(ink, board.x, board.y, look) : paintBoard(ink, board)), 30));
  }
  if (room.kind === 'wc') {
    for (const across of [-14, 14]) {
      const [x, y] = [seat.x + across * Math.abs(inwards.y) + inwards.x * 14, seat.y + across * 0.5];
      things.push(at(x, y, (ink) => {
        box(ink, 'rgba(40,40,60,.2)', x - 4, y - 2, 10, 6, 2);
        box(ink, '#ffffff', x - 5, y - 6, 10, 7, 2);
        oval(ink, '#a8d4d8', x, y - 3, 3.2, 1.9);
      }));
    }
  }
  return things;
}

/** A box seen from above, turned like the room it is in. */
function paintBlock(ink: Ink, { x, y }: Point, turn: number, half: number, deep: number, tall: number, colour: number): Shape {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corners = ([[-half, -deep], [half, -deep], [half, deep], [-half, deep]] as const).map(([across, down]) => ({
    x: x + across * cos - down * sin,
    y: y + across * sin + down * cos,
  }));
  fillCorners(ink, 'rgba(50,30,30,.2)', ...cornersOf(corners.map((corner) => ({ x: corner.x + 2.4, y: corner.y + 1.6 }))));
  for (const { from, to, light } of visibleSides(corners)) {
    fillCorners(ink, lit(colour, 0.5 + light * 0.25), [from.x, from.y], [to.x, to.y], [to.x, to.y - tall], [from.x, from.y - tall]);
  }
  const top = raised(corners, tall);
  fillCorners(ink, css(colour), ...cornersOf(top));
  return top;
}

function paintDesk(ink: Ink, spot: Point, turn: number, isLab: boolean): void {
  paintBlock(ink, spot, turn, DESK.half, DESK.deep, 4.5, isLab ? 0xf1efe4 : 0xc98a55);
  const [x, y] = [spot.x, spot.y - 4.5];
  if (isLab) {
    box(ink, '#22343a', x - 3.4, y - 6, 6.8, 5, 0.8);
    box(ink, '#7aeacd', x - 2.8, y - 5.4, 5.6, 3.8, 0.4);
    box(ink, '#22343a', x - 0.7, y - 1.2, 1.4, 1.4);
  } else {
    box(ink, css(COLOURS.cream), x - 3.2, y - 1.6, 3.6, 2.6, 0.3);
    line(ink, '#2f7f86', 0.6, [x + 1.4, y + 0.6], [x + 3.4, y - 1.2]);
  }
}

/** Seen from behind if they are facing up the picture. */
function paintStudent(ink: Ink, x: number, y: number, look: number, isFacingUp: boolean): void {
  const shirt = SHIRTS[look % SHIRTS.length]!;
  const skin = SKINS[(look * 3) % SKINS.length]!;
  oval(ink, 'rgba(40,30,40,.25)', x + 1.4, y + 0.6, 5.4, 2.2);
  box(ink, shirt, x - 4.4, y - 7.5, 8.8, 8, 3);
  box(ink, 'rgba(20,25,50,.16)', x + 1, y - 7.5, 3.4, 8, 2);
  oval(ink, skin, x, y - 11, 4.3, 4.5);
  const hair = look % 5 === 0 ? '#4a2f22' : '#2b1a14';
  if (look % 3 === 0) box(ink, hair, x - 4.6, y - 12.5, 9.2, 8.4, 3);
  if (look % 3 === 0 && !isFacingUp) oval(ink, skin, x, y - 10.4, 3.5, 3.8);
  inside(ink, () => ink.rect(x - 6, y - 17, 12, isFacingUp ? 9.4 : 5.4), () => oval(ink, hair, x, y - 11.4, 4.7, 4.9));
  if (!isFacingUp) for (const side of [-1, 1]) oval(ink, '#2b1a14', x + side * 1.7, y - 10.4, 0.65, 0.85);
}

function paintTeacher(ink: Ink, { x, y }: Point, look: number): void {
  const isSaree = look % 2 === 0;
  const cloth = isSaree ? '#8a3f5e' : '#4c6f73';
  oval(ink, 'rgba(40,30,40,.28)', x + 1.6, y + 0.6, 6, 2.4);
  box(ink, isSaree ? cloth : '#33424a', x - 4, y - 8, 8, 8.6, 1.6);
  box(ink, cloth, x - 5, y - 15, 10, 10, 3.4);
  if (isSaree) fillCorners(ink, css(COLOURS.yellow), [x - 5, y - 13], [x - 2, y - 15], [x + 4.6, y - 5], [x + 2.4, y - 4]);
  else fillCorners(ink, css(COLOURS.cream), [x - 1.8, y - 15], [x + 1.8, y - 15], [x, y - 9]);
  oval(ink, SKINS[look % SKINS.length]!, x, y - 18.6, 4.6, 4.9);
  const hair = look % 3 === 0 ? '#8d8f94' : '#2b1a14';
  if (isSaree) oval(ink, hair, x + 3.6, y - 22, 2.6);
  inside(ink, () => ink.rect(x - 7, y - 26, 14, 6), () => oval(ink, hair, x, y - 19, 5, 5.3));
  for (const side of [-1, 1]) {
    ink.strokeStyle = '#2b1a14';
    ink.lineWidth = 0.6;
    ink.strokeRect(x + side * 2 - 1.4, y - 19.4, 2.8, 2.2);
  }
}

function paintBoard(ink: Ink, { x, y }: Point): void {
  box(ink, '#7a4a2c', x - 19, y - 14.4, 38, 11.4, 0.8);
  box(ink, '#24564a', x - 18, y - 13.4, 36, 9.4, 0.4);
  for (const [from, to, down] of [[-15, -3, 10.6], [-15, 2, 8.4], [5, 15, 10.6]] as const) line(ink, 'rgba(255,255,255,.75)', 0.6, [x + from, y - down], [x + to, y - down]);
}

/** Desks in offices, with more paper than people. */
function officeFurniture(paintPerson: PaintPerson): Standing[] {
  return ROOMS.filter(({ kind }) => kind === 'office').map(({ shape, id }) => {
    const { left, right, top, bottom } = boundsOf(shape);
    const isTriangle = id.includes('OFFICE');
    const spot = { x: isTriangle ? (id.endsWith('W') ? 862 : 1142) : (left + right) / 2, y: isTriangle ? 402 : (top + bottom) / 2 + 4 };
    return at(spot.x, spot.y, (ink) => {
      paintPerson(ink, spot.x, spot.y - 5, id.length + Math.round(left), false);
      paintBlock(ink, spot, 0, 13, 5, 5, WOOD);
      for (const [x, height] of [[-8, 5], [-2, 8], [6, 3]] as const) {
        box(ink, css(COLOURS.cream), spot.x + x - 2.4, spot.y - 7 - height, 5, height, 0.4);
        box(ink, 'rgba(120,90,60,.35)', spot.x + x - 2.4, spot.y - 7 - height / 2, 5, 0.5);
      }
    });
  });
}

function corridorFurniture(paintPerson: PaintPerson): Standing[] {
  const things: Standing[] = [];
  for (const [left, top] of SEATING) {
    for (let bench = 0; bench < 4; bench++) {
      for (const down of [11, 44]) {
        const spot = { x: left + 21 + bench * 37, y: top + down };
        things.push(at(spot.x, spot.y, (ink) => {
          paintBlock(ink, spot, 0, 12, 3, 4, WOOD);
          line(ink, 'rgba(255,230,190,.35)', 0.7, [spot.x - 11, spot.y - 4.6], [spot.x + 11, spot.y - 4.6]);
        }));
        if ((bench * 3 + down + left) % 5 === 0) things.push(at(spot.x, spot.y + 1, (ink) => paintPerson(ink, spot.x + 3, spot.y - 1, bench + left + down, false)));
      }
    }
  }
  for (const [x, y] of PLANTS) things.push(at(x, y, (ink) => paintPlant(ink, x, y)));
  return things;
}

/** In corners, where nobody can walk. */
const PLANTS = [
  [480, 795], [606, 794], [1398, 779], [1524, 780], [497, 168], [610, 168], [1394, 153], [1507, 153],
  [942, 520], [1056, 520], [971, 303], [1029, 303], [279, 247], [1725, 232],
] as const;

function paintPlant(ink: Ink, x: number, y: number): void {
  oval(ink, 'rgba(40,30,40,.25)', x + 3, y + 1, 6, 2.6);
  fillCorners(ink, '#b9623f', [x - 4, y - 5], [x + 4, y - 5], [x + 3, y + 1], [x - 3, y + 1]);
  box(ink, '#d27c54', x - 4.6, y - 6.4, 9.2, 2.2, 0.8);
  for (const [turn, colour] of [[-1.1, '#2f6b49'], [1.1, '#2f6b49'], [-0.55, '#4c9159'], [0.55, '#4c9159'], [0, '#7db365']] as const) {
    oval(ink, colour, x + Math.sin(turn) * 5.4, y - 7 - Math.cos(turn) * 6, 2.2, 6.4, turn);
  }
}
