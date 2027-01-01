// Paints the office in the same warm light as the rest of the game, from the left. Everything that stands up gets its own
// picture, so that people can walk behind it.

import { ball, box, fade, inside, line, oval, shape, type Spot } from '../../core/ink';
import { COLOURS, FONTS, css, mix } from '../../core/look';
import type { Ink } from '../../core/picture';
import { FURNITURE, PARTITIONS, PARTITION_TALL, ROOMS, STAIRS, WALL, WALLS, WORLD, type Area, type Floor, type Flooring, type Furniture, type Partition, type Point, type Thing, type Wall } from './map';

const PLASTER = 0xf6e6c2;
const PLASTER_FOOT = 0xdcbf8b;
const PLINTH = 0x5b706c;
const WOOD = 0xb0683d;
const DARK_WOOD = 0x7d4a2b;
const GLASS = 'rgba(143,208,207,.42)';
const FRAME = '#47676b';
const PAPER = ['#fffaf0', '#ffe9a8', '#cfeee6', '#ffd3c4', '#e4dcf5'] as const;
const INK_BLUE = '#2d4a57';

const FLOORINGS: Record<Flooring, readonly [light: string, dark: string, size: number]> = {
  tiles: ['#f4e7c9', '#ecdbb6', 40],
  carpet: ['#7fa7a6', '#769e9e', 20],
  wood: ['#dba871', '#cf9a62', 24],
  bare: ['#d6cdbd', '#cec4b2', 60],
  teal: ['#bfd8cf', '#b1cdc4', 34],
};

/** A picture with its own starting point: the spot on the floor where the thing stands. */
export interface Standing {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  /** Things with a bigger y are drawn in front. */
  readonly order: number;
  readonly bounds: Area;
  readonly paint: (ink: Ink) => void;
}

// ---- Helpers ----

/** A box that stands up. x is its left, and y is its front edge. */
function block(ink: Ink, x: number, y: number, width: number, deep: number, tall: number, top: number, front: number, corner = 3): void {
  shape(ink, 'rgba(50,35,45,.2)', [x + width, y - deep], [x + width + tall * 0.35, y - deep + 8], [x + width + tall * 0.35, y + 4], [x + 6, y + 5], [x, y]);
  box(ink, fade(ink, [x, 0], [x + width, 0], mix(front, 0xffffff, 0.1), mix(front, 0x2b1a2e, 0.14)), x, y - tall - 4, width, tall + 4, corner);
  box(ink, fade(ink, [x, y - deep - tall], [x + width, y - tall], mix(top, 0xffffff, 0.22), css(top)), x, y - deep - tall, width, deep, corner);
  box(ink, 'rgba(255,255,255,.4)', x + 2, y - tall - 1.5, width - 4, 1.5);
}

export function words(ink: Ink, text: string, x: number, y: number, size: number, colour: string, isHeading = false): void {
  ink.fillStyle = colour;
  ink.font = `${size}px ${isHeading ? FONTS.heading : FONTS.body}`;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillText(text, x, y);
}

/** A sheet of paper with lines that look like writing. */
function sheet(ink: Ink, x: number, y: number, width: number, height: number, colour: string, lines = 3): void {
  box(ink, 'rgba(60,40,30,.25)', x + 1, y + 1.5, width, height, 1);
  box(ink, colour, x, y, width, height, 1);
  for (let row = 0; row < lines; row++) box(ink, 'rgba(45,74,87,.5)', x + 2.5, y + 3 + row * 3.2, (width - 5) * (row === lines - 1 ? 0.6 : 1), 1.1);
}

// ---- Floors ----

/** Whatever lies flat: the floors, the light, the mats, and the shadows of the walls. */
export function paintFloor(ink: Ink, floor: Floor): void {
  box(ink, floor === 0 ? '#4c8c5c' : '#16363d', 0, 0, WORLD.width, WORLD.height);
  if (floor === 0) paintGarden(ink);
  const rooms = ROOMS.filter((room) => room.floor === floor);
  for (const room of rooms) box(ink, 'rgba(12,32,36,.35)', room.left + 18, room.top + 20, room.right - room.left + 8, room.bottom - room.top + 8);

  for (const room of rooms) {
    inside(ink, () => ink.rect(room.left, room.top, room.right - room.left, room.bottom - room.top), () => {
      paintFlooring(ink, room, room.flooring);
      // Afternoon light from windows that nobody has cleaned.
      if (room.flooring !== 'tiles') {
        for (let x = room.left - 120; x < room.right; x += 170) {
          shape(ink, 'rgba(255,240,190,.16)', [x, room.top], [x + 62, room.top], [x + 250, room.bottom], [x + 170, room.bottom]);
        }
      }
    });
  }
  for (const { from, to } of WALLS.filter((wall) => wall.floor === floor)) {
    if (from.y === to.y) box(ink, fade(ink, [0, from.y], [0, from.y + 34], 'rgba(60,40,45,.3)', 'rgba(60,40,45,0)'), from.x, from.y, to.x - from.x, 34);
    else box(ink, fade(ink, [from.x, 0], [from.x + 26, 0], 'rgba(60,40,45,.3)', 'rgba(60,40,45,0)'), from.x, from.y, 26, to.y - from.y);
  }
  for (const { door, sign } of rooms) if (door) paintMat(ink, door, sign === 'HR' ? '#a8473a' : '#4b6f74');
  if (floor === 0) paintWelcome(ink);
  if (floor === 1) paintStairsDown(ink);
}

function paintGarden(ink: Ink): void {
  for (let blade = 0; blade < 1400; blade++) {
    const [x, y] = [(blade * 397) % WORLD.width, (blade * 719) % WORLD.height];
    line(ink, blade % 2 ? 'rgba(165,210,125,.5)' : 'rgba(35,90,65,.4)', 2, [x, y], [x + 2, y - 7]);
  }
  for (const [x, y, size] of [[330, 260, 60], [250, 700, 74], [350, 1180, 58], [270, 1560, 70], [2190, 420, 58], [2200, 980, 70], [2190, 1480, 62], [700, 1790, 62], [520, 1840, 50], [1660, 1800, 66], [1900, 1780, 54]] as const) {
    oval(ink, 'rgba(15,45,45,.3)', x + 18, y + 20, size, size * 0.6);
    ball(ink, x, y, size, '#8fc46e', '#2f6f4c');
    ball(ink, x - size * 0.3, y - size * 0.3, size * 0.55, '#a9d582', '#5a9d5c');
  }
  // The path to the door.
  const path = { left: 1120, top: 1760, width: 140, height: 220 };
  box(ink, '#b98c5a', path.left - 8, path.top, path.width + 16, path.height);
  for (let y = path.top; y < WORLD.height; y += 35) for (let x = path.left; x < path.left + path.width; x += 35) box(ink, (x + y) % 2 ? '#f1deb4' : '#e6cf9d', x + 1, y + 1, 33, 33, 3);
}

function paintFlooring(ink: Ink, { left, top, right, bottom }: Area, kind: Flooring): void {
  const [light, dark, size] = FLOORINGS[kind];
  box(ink, light, left, top, right - left, bottom - top);
  if (kind === 'wood') {
    for (let y = top, row = 0; y < bottom; y += size, row++) {
      if (row % 2) box(ink, dark, left, y, right - left, size);
      box(ink, 'rgba(110,65,35,.28)', left, y, right - left, 1.5);
      for (let x = left + ((row * 137) % 170); x < right; x += 170) box(ink, 'rgba(110,65,35,.28)', x, y, 1.5, size);
    }
    return;
  }
  for (let x = Math.floor(left / size) * size; x < right; x += size) {
    for (let y = Math.floor(top / size) * size; y < bottom; y += size) {
      const isDark = ((x + y) / size) % 2 === 1;
      if (isDark) box(ink, dark, x, y, size, size);
      if (kind === 'carpet') {
        box(ink, 'rgba(255,255,255,.07)', x + 4, y + 4, 3, 3);
        continue;
      }
      box(ink, 'rgba(255,255,255,.34)', x, y, size, 1.5);
      box(ink, 'rgba(120,85,50,.16)', x, y + size - 1, size, 1);
      box(ink, 'rgba(120,85,50,.16)', x + size - 1, y, 1, size);
    }
  }
  if (kind === 'bare') for (const [x, y] of [[90, 120], [310, 260], [560, 90]] as const) oval(ink, 'rgba(110,90,70,.1)', left + x, top + y, 70, 26, 0.3);
}

const paintMat = (ink: Ink, { x, y }: Point, colour: string): void => {
  box(ink, 'rgba(50,35,45,.25)', x - 23, y - 33, 52, 72, 5);
  box(ink, colour, x - 26, y - 36, 52, 72, 5);
  box(ink, 'rgba(255,255,255,.18)', x - 21, y - 31, 42, 62, 3);
};

function paintWelcome(ink: Ink): void {
  box(ink, '#a8473a', 1110, 1640, 160, 54, 6);
  box(ink, 'rgba(255,255,255,.2)', 1116, 1646, 148, 42, 4);
  words(ink, 'ALL THE BEST', 1190, 1668, 17, css(COLOURS.cream), true);
}

/** Upstairs, the stairs are a hole with steps going down into it. */
function paintStairsDown(ink: Ink): void {
  const { left, top, right, bottom } = STAIRS;
  box(ink, '#0e2226', left, top, right - left, bottom - top);
  const steps = 9;
  const size = (bottom - top) / steps;
  for (let step = 0; step < steps; step++) {
    const light = step / steps;
    box(ink, mix(0x23434a, 0xe9d3a4, light), left + 6, top + step * size, right - left - 12, size - 4);
    box(ink, `rgba(255,255,255,${0.5 * light})`, left + 6, top + step * size, right - left - 12, 3);
  }
  box(ink, fade(ink, [0, top], [0, top + 90], 'rgba(8,22,26,.9)', 'rgba(8,22,26,0)'), left, top, right - left, 90);
}

// ---- Walls ----

/** Pictures on the walls. x is the middle, and y is the line of the wall. */
interface Decor extends Point {
  readonly floor: Floor;
  readonly kind: 'poster' | 'clock' | 'window' | 'frame';
  readonly text?: string;
}
const decor = (floor: Floor, kind: Decor['kind'], x: number, y: number, text?: string): Decor => ({ floor, kind, x, y, text });
const DECOR: readonly Decor[] = [
  decor(0, 'window', 850, 120), decor(0, 'frame', 790, 120), decor(0, 'frame', 910, 120),
  decor(0, 'window', 1480, 120), decor(0, 'window', 1940, 120), decor(0, 'clock', 1600, 120),
  decor(0, 'poster', 700, 540, 'SMILE'), decor(0, 'clock', 780, 540),
  decor(0, 'poster', 700, 860, 'HIRE US'), decor(0, 'clock', 780, 860),
  decor(0, 'poster', 625, 1180, 'BREATHE'), decor(0, 'poster', 915, 1180, 'SIT STRAIGHT'),
  decor(0, 'poster', 1515, 1180, 'NO GYAAN'), decor(0, 'poster', 1905, 1180, 'BE YOURSELF*'),
  decor(0, 'clock', 1370, 600), decor(0, 'window', 1790, 600),
  decor(1, 'window', 620, 120), decor(1, 'window', 980, 120), decor(1, 'clock', 1190, 120),
  decor(1, 'window', 1700, 120), decor(1, 'window', 1900, 120), decor(1, 'clock', 1400, 600), decor(1, 'poster', 1600, 600, 'FILE IT'),
];

function paintDecor(ink: Ink, { kind, text = '' }: Decor): void {
  if (kind === 'window') {
    box(ink, css(WOOD), -42, -35, 84, 27, 2);
    box(ink, fade(ink, [0, -33], [0, -10], '#8fd6e0', '#fdeab8'), -39, -32, 78, 21);
    for (const x of [-14, 13]) box(ink, css(WOOD), x, -33, 2.5, 23);
    shape(ink, 'rgba(255,255,255,.5)', [-34, -11], [-26, -11], [-16, -32], [-24, -32]);
  } else if (kind === 'clock') {
    oval(ink, FRAME, 0, -21, 12);
    oval(ink, '#fffaf0', 0, -21, 9.5);
    line(ink, '#b23c22', 1.6, [0, -28], [0, -21], [5, -18]);
  } else if (kind === 'frame') {
    box(ink, css(COLOURS.yellow), -11, -34, 22, 24, 1);
    box(ink, '#fffaf0', -8, -31, 16, 18);
    oval(ink, '#d99a6c', 0, -24, 4);
    box(ink, INK_BLUE, -6, -19, 12, 6, 3);
  } else {
    const wide = Math.max(46, text.length * 7 + 10);
    box(ink, css(COLOURS.sign), -wide / 2, -34, wide, 24, 2);
    words(ink, text, 0, -21.5, 11, css(COLOURS.yellow));
  }
}

const half = WALL.thick / 2;
const isAcross = ({ from, to }: Pick<Wall, 'from' | 'to'>): boolean => from.y === to.y;

/** Walls that run across show their front. Those that run down show their top, and their front at the near end. */
function standingWall(wall: Wall, index: number): Standing {
  const { floor, from, to, kind } = wall;
  const name = `tnp-wall-${index}`;
  const top = kind === 'glass' ? mix(0x8fd0cf, 0xffffff, 0.35) : '#fff4da';
  if (!isAcross(wall)) {
    const long = to.y - from.y;
    return {
      name, x: from.x, y: from.y, order: from.y,
      bounds: { left: -half - 1, right: half + 1, top: -WALL.tall - half - 1, bottom: long + half + 1 },
      paint: (ink) => {
        box(ink, fade(ink, [-half, 0], [half, 0], css(PLASTER), css(PLASTER_FOOT)), -half, long + half - WALL.tall, WALL.thick, WALL.tall);
        box(ink, css(PLINTH), -half, long + half - 7, WALL.thick, 7);
        box(ink, top, -half, -WALL.tall - half, WALL.thick, long + WALL.thick);
        box(ink, 'rgba(120,85,50,.35)', half - 1.5, -WALL.tall - half, 1.5, long + WALL.thick);
        box(ink, 'rgba(255,255,255,.7)', -half, -WALL.tall - half, 2, long + WALL.thick);
      },
    };
  }
  const long = to.x - from.x;
  // Walls that go on below this one are in front of its front.
  const crossings = WALLS.filter((other) => other.floor === floor && !isAcross(other) && other.to.y > from.y + 1 && other.from.y <= from.y && other.from.x >= from.x && other.from.x <= to.x).map((other) => other.from.x - from.x);
  const hung = DECOR.filter((each) => each.floor === floor && each.y === from.y && each.x > from.x && each.x < to.x);
  return {
    name, x: from.x, y: from.y, order: from.y,
    bounds: { left: -half - 1, right: long + half + 1, top: -WALL.tall - half - 1, bottom: half + 1 },
    paint: (ink) => {
      const isGlass = kind === 'glass';
      inside(ink, () => {
        // Everything but the crossings.
        let start = -half;
        for (const at of [...crossings].sort((a, b) => a - b)) {
          if (at - half > start) ink.rect(start, -WALL.tall, at - half - start, WALL.tall + half + 1);
          start = at + half;
        }
        if (start < long + half) ink.rect(start, -WALL.tall, long + half - start, WALL.tall + half + 1);
      }, () => {
        const front = half - WALL.tall;
        if (isGlass) {
          box(ink, GLASS, -half, front, long + WALL.thick, WALL.tall);
          box(ink, 'rgba(255,255,255,.35)', long * 0.15, front, 14, WALL.tall);
          for (const x of [-half, long / 2 - 2, long + half - 4]) box(ink, FRAME, x, front, 4, WALL.tall);
        } else {
          box(ink, fade(ink, [0, front], [0, half], css(PLASTER), css(PLASTER_FOOT)), -half, front, long + WALL.thick, WALL.tall);
          box(ink, css(PLINTH), -half, half - 7, long + WALL.thick, 7);
          box(ink, 'rgba(255,255,255,.25)', -half, half - 7, long + WALL.thick, 1.5);
        }
        for (const each of hung) {
          ink.save();
          ink.translate(each.x - from.x, half);
          paintDecor(ink, each);
          ink.restore();
        }
      });
      box(ink, top, -half, -WALL.tall - half, long + WALL.thick, WALL.thick);
      box(ink, 'rgba(120,85,50,.35)', -half, -WALL.tall + half - 1.5, long + WALL.thick, 1.5);
      box(ink, 'rgba(255,255,255,.7)', -half, -WALL.tall - half, long + WALL.thick, 2);
    },
  };
}

function standingPartition(partition: Partition, index: number): Standing {
  const { left, top, right, bottom } = partition;
  const [width, long] = [right - left, bottom - top];
  const isFlat = width > long;
  return {
    name: `tnp-partition-${index}`, x: left, y: bottom, order: isFlat ? bottom : top,
    bounds: { left: -2, right: width + 2, top: -long - PARTITION_TALL - 2, bottom: 2 },
    paint: (ink) => {
      if (isFlat) {
        box(ink, GLASS, 0, -PARTITION_TALL, width, PARTITION_TALL);
        for (let x = 12; x < width - 16; x += 74) shape(ink, 'rgba(255,255,255,.38)', [x, 0], [x + 9, 0], [x + 25, -PARTITION_TALL], [x + 16, -PARTITION_TALL]);
        box(ink, FRAME, 0, -4, width, 4);
        for (const x of [0, width - 4]) box(ink, FRAME, x, -PARTITION_TALL, 4, PARTITION_TALL);
      } else {
        box(ink, GLASS, 0, -long - PARTITION_TALL, width, long + PARTITION_TALL);
        box(ink, FRAME, 0, -PARTITION_TALL, width, PARTITION_TALL);
      }
      box(ink, '#6f9194', 0, -long - PARTITION_TALL, width, long);
      box(ink, 'rgba(255,255,255,.55)', 0, -long - PARTITION_TALL, isFlat ? width : 1.5, isFlat ? 1.5 : long);
    },
  };
}

// ---- Furniture ----

interface ThingArt {
  /** How far the picture reaches from the spot: to each side, and up. */
  readonly side: number;
  readonly up: number;
  readonly paint: (ink: Ink, seed: number) => void;
}

const THINGS: Record<Thing, ThingArt> = {
  desk: {
    side: 76, up: 84,
    paint: (ink, seed) => {
      block(ink, -58, 0, 116, 40, 24, 0xc98a4b, 0x9a5f34);
      box(ink, 'rgba(60,30,15,.3)', -50, -20, 30, 15, 2);
      box(ink, css(COLOURS.yellow), -37, -14, 5, 2);
      // A screen with its back to visitors, files, and a mug.
      box(ink, '#27373c', -54, -80, 36, 25, 3);
      box(ink, '#3d5258', -51, -77, 30, 19, 2);
      box(ink, '#27373c', -39, -56, 6, 7);
      box(ink, '#27373c', -46, -50, 20, 3, 1.5);
      pile(ink, 40, -40, 24, 2 + (seed % 3));
      oval(ink, '#fffaf0', 20, -52, 4.5, 2.5);
      box(ink, '#fffaf0', 15.5, -52, 9, 9, 2);
      sheet(ink, -10, -46, 16, 12, PAPER[seed % PAPER.length]!);
    },
  },
  meeting: {
    side: 372, up: 96,
    paint: (ink) => {
      block(ink, -350, 0, 700, 62, 26, 0x9c5d37, 0x74411f, 10);
      box(ink, 'rgba(255,225,170,.22)', -336, -82, 672, 20, 8);
      for (const x of [-280, -140, 0, 140, 280]) {
        sheet(ink, x - 9, -56, 18, 14, PAPER[0]);
        box(ink, '#8fd0cf', x + 18, -66, 7, 16, 2);
        box(ink, '#fffaf0', x + 18, -69, 7, 4, 1);
      }
    },
  },
  chair: {
    side: 26, up: 54,
    paint: (ink) => {
      oval(ink, 'rgba(50,35,45,.25)', 3, 0, 22, 7);
      for (const x of [-15, 12]) box(ink, '#39484c', x, -16, 3, 16);
      box(ink, fade(ink, [0, -50], [0, -18], '#3f8088', '#28585f'), -17, -52, 34, 36, 7);
      box(ink, '#4f97a0', -18, -23, 36, 10, 4);
    },
  },
  guest: {
    side: 26, up: 50,
    paint: (ink) => {
      oval(ink, 'rgba(50,35,45,.25)', 3, 0, 20, 6);
      for (const x of [-15, 12]) box(ink, '#39484c', x, -16, 3, 17);
      box(ink, fade(ink, [0, -40], [0, -10], '#d9795c', '#a8503a'), -18, -42, 36, 32, 7);
      box(ink, 'rgba(255,255,255,.25)', -14, -40, 28, 3, 2);
    },
  },
  waiting: {
    side: 76, up: 50,
    paint: (ink) => {
      box(ink, 'rgba(50,35,45,.22)', -62, -8, 134, 14, 6);
      box(ink, '#6f8287', -66, -12, 132, 4, 2);
      for (const x of [-58, 54]) box(ink, '#56686d', x, -12, 4, 13);
      for (const x of [-44, 0, 44]) {
        box(ink, fade(ink, [0, -46], [0, -18], '#7fb0b5', '#4d8389'), x - 19, -46, 38, 28, 6);
        box(ink, '#93c3c7', x - 20, -24, 40, 13, 5);
        for (let hole = -2; hole < 3; hole++) box(ink, 'rgba(20,50,55,.35)', x + hole * 6 - 1, -40, 2, 10, 1);
      }
    },
  },
  plant: {
    side: 34, up: 78,
    paint: (ink) => {
      oval(ink, 'rgba(50,35,45,.25)', 6, 0, 20, 7);
      shape(ink, fade(ink, [-13, 0], [13, 0], '#d9744f', '#9c452c'), [-14, -24], [14, -24], [10, 1], [-10, 1]);
      box(ink, '#e58a63', -16, -28, 32, 7, 3);
      for (const [x, y, turn] of [[-15, -42, -0.7], [15, -44, 0.7], [-8, -56, -0.3], [9, -58, 0.35], [0, -48, 0]] as const) {
        oval(ink, fade(ink, [x - 10, y - 14], [x + 8, y + 14], '#8cc870', '#2f7350'), x, y, 8, 20, turn);
      }
    },
  },
  cooler: {
    side: 28, up: 92,
    paint: (ink) => {
      block(ink, -15, 0, 30, 22, 38, 0xf6f1e4, 0xe2d9c4);
      box(ink, fade(ink, [-12, 0], [12, 0], 'rgba(170,228,240,.95)', 'rgba(84,160,188,.95)'), -12, -88, 24, 34, 8);
      box(ink, 'rgba(255,255,255,.6)', -8, -82, 4, 22, 2);
      for (const [x, colour] of [[-6, '#4d9fc4'], [5, '#d9664a']] as const) box(ink, colour, x - 2, -30, 5, 6, 1);
      box(ink, '#8b9a99', -9, -18, 18, 3, 1);
    },
  },
  cabinet: {
    side: 42, up: 92,
    paint: (ink, seed) => {
      block(ink, -28, 0, 56, 26, 58, 0x93aaa6, 0x74908c);
      for (const y of [-54, -36, -18]) {
        box(ink, 'rgba(20,45,50,.28)', -24, y, 48, 15, 2);
        box(ink, '#d9e4e0', -6, y + 6, 12, 2.5, 1);
      }
      if (seed % 2) pile(ink, 0, -62, 30, 4);
    },
  },
  shelf: {
    side: 62, up: 92,
    paint: (ink, seed) => {
      block(ink, -48, 0, 96, 22, 64, 0xb9773f, DARK_WOOD);
      for (const y of [-60, -40, -20]) {
        box(ink, '#4d2c18', -44, y, 88, 17);
        for (let x = -42, book = 0; x < 38; book++) {
          const wide = 5 + ((book * 7 + seed * 3 + y) & 3);
          const tall = 12 + ((book * 5 + seed) & 3);
          box(ink, ['#d9664a', '#e8b84a', '#4f97a0', '#7c6aa6', '#f1e3c2', '#5f9d5c'][(book + seed - y) % 6]!, x, y + 17 - tall, wide, tall, 1);
          x += wide + 1;
        }
      }
    },
  },
  sofa: {
    side: 82, up: 62,
    paint: (ink) => {
      block(ink, -65, 0, 130, 40, 16, 0xd98262, 0xa8503a, 9);
      box(ink, fade(ink, [0, -60], [0, -34], '#e59374', '#b65c44'), -65, -60, 130, 28, 10);
      for (const x of [-65, 51]) box(ink, '#c46a4f', x, -44, 14, 42, 6);
      box(ink, 'rgba(90,35,25,.3)', -1, -38, 2, 22);
      box(ink, css(COLOURS.yellow), -42, -44, 24, 20, 6);
    },
  },
  files: { side: 28, up: 62, paint: (ink, seed) => { oval(ink, 'rgba(50,35,45,.25)', 4, -2, 20, 7); pile(ink, 0, 0, 32, 7 + (seed % 5)); } },
  printer: {
    side: 42, up: 62,
    paint: (ink) => {
      block(ink, -27, 0, 54, 32, 24, 0xe9e4d6, 0xc9c2b0);
      box(ink, '#2c3d42', -18, -50, 36, 10, 2);
      sheet(ink, -12, -18, 24, 14, '#fffaf0', 3);
      oval(ink, '#7aeacd', 20, -19, 2);
    },
  },
  chai: {
    side: 76, up: 92,
    paint: (ink) => {
      block(ink, -55, 0, 110, 40, 30, 0xd2a45f, 0x8c5730);
      box(ink, css(COLOURS.coral), -55, -28, 110, 15);
      words(ink, 'CHAI  ₹10', 0, -20, 12, css(COLOURS.deep), true);
      // The kettle, and glasses of hope.
      oval(ink, '#b9c6c4', -28, -52, 16, 13);
      oval(ink, '#e9f0ee', -32, -56, 6, 4);
      box(ink, '#5f7471', -33, -69, 10, 6, 3);
      line(ink, '#9fb0ad', 4, [-14, -52], [-4, -62]);
      for (const x of [14, 27, 40]) {
        box(ink, 'rgba(255,255,255,.6)', x - 5, -58, 10, 14, 2);
        box(ink, '#b9713a', x - 4, -54, 8, 9, 1);
      }
      for (const x of [14, 40]) line(ink, 'rgba(255,255,255,.65)', 2, [x, -62], [x + 3, -68], [x, -74]);
    },
  },
  whiteboard: {
    side: 62, up: 78,
    paint: (ink, seed) => {
      for (const x of [-46, 43]) box(ink, '#71858a', x, -66, 3, 68);
      box(ink, '#71858a', -55, -76, 110, 58, 3);
      box(ink, '#fdfdf8', -51, -72, 102, 50, 2);
      if (seed % 2) {
        words(ink, 'GROUP', 0, -56, 15, '#b23c22', true);
        words(ink, 'DISCUSSION', 0, -39, 13, INK_BLUE, true);
      } else {
        line(ink, '#4f97a0', 2, [-42, -30], [-24, -44], [-8, -38], [12, -58], [34, -66]);
        words(ink, 'hope', 30, -32, 10, '#b23c22');
      }
    },
  },
  boxes: {
    side: 50, up: 78,
    paint: (ink) => {
      block(ink, -33, 0, 38, 32, 28, 0xd9ad72, 0xb98750);
      block(ink, 0, -4, 33, 28, 22, 0xe0b67c, 0xc4925a);
      block(ink, -24, -22, 30, 24, 22, 0xe0b67c, 0xc4925a);
      box(ink, 'rgba(255,255,255,.4)', -16, -28, 30, 4);
    },
  },
  counter: {
    side: 142, up: 78,
    paint: (ink) => {
      block(ink, -124, 0, 248, 34, 30, 0xc98a4b, 0x3f7c85);
      for (let x = -112; x < 110; x += 46) box(ink, 'rgba(255,255,255,.14)', x, -25, 38, 20, 3);
      words(ink, 'ID CARDS MADE HERE', 0, -14, 14, css(COLOURS.cream), true);
      pile(ink, -96, -40, 28, 5);
      box(ink, '#27373c', 68, -76, 32, 24, 3); // the camera for bad photos
      oval(ink, '#8fd0cf', 84, -64, 8);
      oval(ink, '#12333a', 84, -64, 4.5);
    },
  },
  stool: {
    side: 20, up: 34,
    paint: (ink) => {
      oval(ink, 'rgba(50,35,45,.25)', 4, 0, 15, 5);
      for (const x of [-10, 7]) box(ink, '#8c5730', x, -20, 3, 21);
      oval(ink, '#9a5f34', 0, -19, 15, 7);
      oval(ink, '#d49a5d', 0, -22, 15, 7);
    },
  },
  standee: {
    side: 32, up: 92,
    paint: (ink) => {
      oval(ink, 'rgba(50,35,45,.28)', 5, 0, 26, 6);
      box(ink, '#8b9a99', -24, -3, 48, 4, 2);
      box(ink, fade(ink, [0, -90], [0, 0], css(COLOURS.sign), '#0d3a4e'), -24, -90, 48, 88, 3);
      for (const [index, word] of ['PLACE', 'MENT', 'DAY'].entries()) words(ink, word, 0, -74 + index * 15, 13, css(COLOURS.yellow), true);
      words(ink, 'walk in,', 0, -25, 9, css(COLOURS.cream));
      words(ink, 'crawl out', 0, -14, 9, css(COLOURS.cream));
    },
  },
  notices: {
    side: 100, up: 104,
    paint: (ink) => {
      oval(ink, 'rgba(50,35,45,.25)', 6, 0, 86, 7);
      for (const x of [-80, 76]) box(ink, css(DARK_WOOD), x, -96, 5, 97);
      box(ink, css(WOOD), -88, -98, 176, 78, 4);
      box(ink, '#d9a76a', -83, -93, 166, 68, 2);
      box(ink, css(COLOURS.sign), -78, -90, 156, 15, 2);
      words(ink, 'PLACEMENT NOTICES', 0, -82, 11, css(COLOURS.yellow), true);
      const notices = ['FORMALS ONLY', 'CHAI: 1st FL.', 'RESULT: SOON', 'FOUND: 1 TIE'];
      notices.forEach((notice, index) => {
        const [x, y] = [-76 + (index % 2) * 78, -71 + Math.floor(index / 2) * 22];
        box(ink, 'rgba(60,40,30,.3)', x + 1, y + 2, 73, 19, 1);
        box(ink, PAPER[(index + 1) % PAPER.length]!, x, y, 73, 19, 1);
        words(ink, notice, x + 36.5, y + 10.5, 9, INK_BLUE);
        oval(ink, '#b23c22', x + 36.5, y + 1.5, 2);
      });
    },
  },
};

/** Files, one on top of another. They never end. x is the middle, and y is the bottom. */
function pile(ink: Ink, x: number, y: number, width: number, count: number): void {
  for (let file = 0; file < count; file++) {
    const lean = ((file * 5) % 4) - 2;
    box(ink, ['#e8b84a', '#d9664a', '#f1e3c2', '#4f97a0'][file % 4]!, x - width / 2 + lean, y - 5 - file * 4.5, width, 5, 1);
    box(ink, 'rgba(255,255,255,.7)', x - width / 2 + lean + 2, y - 2 - file * 4.5, width - 3, 1);
  }
}

/** Things with files, books or papers come in a few kinds. The others all share one picture. */
const KINDS = 4;
const standingThing = ({ thing, floor, x, y }: Furniture, index: number): Standing => {
  const { side, up, paint } = THINGS[thing];
  // The board downstairs is for the group discussion.
  const seed = thing === 'whiteboard' ? 1 - floor : paint.length > 1 ? index % KINDS : 0;
  return { name: `tnp-${thing}-${seed}`, x, y, order: y, bounds: { left: -side, right: side, top: -up, bottom: 8 }, paint: (ink) => paint(ink, seed) };
};

// ---- Signs and stairs ----

/** The plate above a doorway, which hangs over the corridor. */
function standingSign(sign: string, { x, y }: Point, index: number): Standing {
  const width = sign.length * 9.4 + 26;
  return {
    name: `tnp-sign-${index}`, x, y: y - 48, order: y - 40,
    bounds: { left: -width / 2 - 4, right: width / 2 + 4, top: -74, bottom: -30 },
    paint: (ink) => {
      box(ink, 'rgba(30,25,35,.3)', -width / 2 + 3, -65, width, 28, 5);
      box(ink, css(COLOURS.yellow), -width / 2, -69, width, 28, 5);
      box(ink, css(COLOURS.sign), -width / 2 + 2.5, -66.5, width - 5, 23, 3);
      words(ink, sign, 0, -54.5, 13, css(COLOURS.cream));
    },
  };
}

/** Downstairs, the steps climb away from you. */
function standingStairs(): Standing {
  const { left, right, top, bottom } = STAIRS;
  const [width, long] = [right - left, bottom - top];
  const steps = 8;
  const rise = 7;
  return {
    name: 'tnp-stairs-up', x: left, y: bottom, order: bottom - 24,
    bounds: { left: -16, right: width + 40, top: -long - steps * rise - 34, bottom: 4 },
    paint: (ink) => {
      shape(ink, 'rgba(50,35,45,.25)', [width, -long], [width + 34, -long + 20], [width + 8, 2], [width, 2]);
      const deep = long / steps;
      for (let step = steps - 1; step >= 0; step--) {
        const y = -step * deep - step * rise;
        const light = 1 - step / steps;
        box(ink, mix(0xc9a873, 0xfff3d4, light * 0.5 + 0.5), 0, y - rise - deep, width, deep + 1);
        box(ink, mix(0x8c6a44, 0xb58f60, light), 0, y - rise, width, rise + 0.5);
        box(ink, 'rgba(255,255,255,.55)', 0, y - rise - 2, width, 2);
      }
      const up = long + steps * rise;
      for (const x of [-7, width + 7] as const) {
        const rail: Spot[] = [[x, -34], [x, -up - 30]];
        for (let post = 0; post <= 6; post++) line(ink, '#5f7471', 3, [x, -(up * post) / 6], [x, -(up * post) / 6 - 30]);
        line(ink, '#7d4a2b', 8, ...rail);
        line(ink, '#c98a4b', 3, ...rail.map(([a, b]): Spot => [a - 1, b]));
      }
    },
  };
}

/** Upstairs, rails stop anyone from taking the quick way down. */
function standingRail(x: number, index: number): Standing {
  const long = STAIRS.bottom - STAIRS.top;
  return {
    name: `tnp-rail-${index}`, x, y: STAIRS.bottom, order: STAIRS.top,
    bounds: { left: -6, right: 6, top: -long - 34, bottom: 2 },
    paint: (ink) => {
      for (let post = 0; post <= 6; post++) line(ink, '#5f7471', 3, [0, -(long * post) / 6], [0, -(long * post) / 6 - 30]);
      line(ink, '#7d4a2b', 8, [0, -30], [0, -long - 30]);
      line(ink, '#c98a4b', 3, [-1, -30], [-1, -long - 30]);
    },
  };
}

/** Everything that stands on one floor, except people. */
export function standingOn(floor: Floor): Standing[] {
  const signs = ROOMS.flatMap((room, index) => (room.floor === floor && room.sign && room.door ? [standingSign(room.sign, room.door, index)] : []));
  return [
    ...WALLS.flatMap((wall, index) => (wall.floor === floor ? [standingWall(wall, index)] : [])),
    ...PARTITIONS.flatMap((partition, index) => (partition.floor === floor ? [standingPartition(partition, index)] : [])),
    ...FURNITURE.flatMap((thing, index) => (thing.floor === floor ? [standingThing(thing, index)] : [])),
    ...signs,
    ...(floor === 0 ? [standingStairs()] : [standingRail(STAIRS.left - 5, 0), standingRail(STAIRS.right + 5, 1)]),
  ];
}
