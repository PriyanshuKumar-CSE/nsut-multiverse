// All the pictures, drawn in code once each.

import { ball, box, fade, line, oval, shape } from '../../core/ink';
import { COLOURS, FONTS, css, mix } from '../../core/look';
import { makeInkPicture, type Ink } from '../../core/picture';
import {
  CORRIDORS,
  CORRIDOR_HEIGHT,
  CORRIDOR_LEFT,
  PASSAGES,
  PASSAGE_WIDTH,
  ROOMS,
  STAIRS,
  WORLD,
  doorstep,
  type Furniture,
  type Room,
} from './building';

const WALL_HEIGHT = 150;
const ROOF = 26;
const WOOD = '#b0683d';
const BRICK = '#8e4a2c';
const DARK = '#27363a';
const SHADE = 'rgba(40,40,30,.2)';
const LEAF = ['#8cc06c', '#336f4a'] as const;

// ---- The building. It is too big for one picture on some phones, so it is cut into pieces. ----

const PIECE = { width: 800, height: 660 } as const;

export function addBuilding(scene: Phaser.Scene): void {
  for (let x = 0; x < WORLD.width; x += PIECE.width) {
    for (let y = 0; y < WORLD.height; y += PIECE.height) {
      const name = `apj-building-${x}-${y}`;
      makeInkPicture(scene, name, PIECE.width, PIECE.height, (ink) => {
        ink.translate(-x, -y);
        paintGarden(ink);
        paintFloors(ink);
        for (const { top, right } of CORRIDORS) paintTopWall(ink, top, right);
        for (const room of ROOMS) {
          if (room.wall === 'top') paintDoor(ink, room);
          else paintLowerRoom(ink, room);
        }
      });
      scene.add.image(x, y, name).setOrigin(0).setDepth(-1);
    }
  }
}

function paintGarden(ink: Ink): void {
  box(ink, '#4d8d5b', 0, 0, WORLD.width, WORLD.height);
  for (let index = 0; index < 700; index++) {
    // Spread about, but the same every time.
    const [x, y] = [(index * 397) % WORLD.width, (index * 251 + index * index * 7) % WORLD.height];
    line(ink, index % 3 ? '#5da169' : '#3f7b4e', 2, [x, y], [x + 3, y - 7]);
  }
  for (const y of [660, 1340]) {
    for (let x = 1000; x < 1720; x += 90) {
      oval(ink, SHADE, x + 14, y + 26, 46, 18);
      ball(ink, x, y + ((x / 90) % 2 ? 14 : -8), 40, ...LEAF);
      for (const dx of [-16, 4, 20]) oval(ink, dx > 0 ? css(COLOURS.yellow) : '#ff8d73', x + dx, y - 8 + dx / 3, 4);
    }
  }
  for (const [x, y] of [[2760, 330], [2960, 420], [3080, 240], [2800, 1020], [2980, 1130], [3090, 900], [2850, 700]] as const) {
    oval(ink, SHADE, x + 30, y + 40, 80, 30);
    ball(ink, x, y, 66, ...LEAF);
  }
}

function paintFloors(ink: Ink): void {
  for (const { top, right } of CORRIDORS) {
    box(ink, SHADE, CORRIDOR_LEFT + 10, top + 20, right - CORRIDOR_LEFT + 14, CORRIDOR_HEIGHT + 44, 8);
    box(ink, BRICK, CORRIDOR_LEFT - 12, top - 10, right - CORRIDOR_LEFT + 24, CORRIDOR_HEIGHT + 46, 6);
    box(ink, WOOD, CORRIDOR_LEFT - 12, top - 10, right - CORRIDOR_LEFT + 24, CORRIDOR_HEIGHT + 24, 6);
  }
  const { top } = CORRIDORS[0];
  const bottom = CORRIDORS[2].top + 20;
  for (const x of PASSAGES) {
    box(ink, WOOD, x - PASSAGE_WIDTH / 2 - 12, top + 100, PASSAGE_WIDTH + 24, bottom - top - 100);
    paintTiles(ink, x - PASSAGE_WIDTH / 2, top, PASSAGE_WIDTH, bottom - top);
  }
  for (const corridor of CORRIDORS) {
    paintTiles(ink, CORRIDOR_LEFT, corridor.top, corridor.right - CORRIDOR_LEFT, CORRIDOR_HEIGHT);
    paintStairs(ink, corridor.top);
  }
}

function paintTiles(ink: Ink, left: number, top: number, width: number, height: number): void {
  const tile = 40;
  for (let x = left; x < left + width; x += tile) {
    for (let y = top; y < top + height; y += tile) {
      const isLight = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0;
      const [across, down] = [Math.min(tile, left + width - x), Math.min(tile, top + height - y)];
      box(ink, isLight ? '#f7e8c4' : '#efdbae', x, y, across, down);
      box(ink, 'rgba(255,255,255,.35)', x, y, across, 2);
      box(ink, 'rgba(150,105,60,.2)', x, y + down - 1, across, 1);
    }
  }
}

/** The way across the middle, with a rail to split it. */
function paintStairs(ink: Ink, top: number): void {
  const { left, right } = STAIRS;
  for (let x = left; x < right; x += 20) {
    box(ink, x < (left + right) / 2 ? '#dcc08a' : '#e6cd9b', x, top, 20, CORRIDOR_HEIGHT);
    box(ink, 'rgba(90,55,30,.35)', x + 17, top, 3, CORRIDOR_HEIGHT);
    box(ink, 'rgba(255,255,255,.45)', x, top, 3, CORRIDOR_HEIGHT);
  }
  const middle = top + CORRIDOR_HEIGHT / 2;
  box(ink, SHADE, left + 4, middle + 2, right - left, 14, 4);
  box(ink, BRICK, left, middle - 8, right - left, 16, 4);
  box(ink, WOOD, left, middle - 22, right - left, 8, 4);
  for (let x = left + 6; x < right; x += 38) box(ink, WOOD, x, middle - 18, 6, 20);
}

/** The parts of the wall between the side passages. */
function wallParts(top: number, right: number): [left: number, right: number][] {
  if (top === CORRIDORS[0].top) return [[CORRIDOR_LEFT, right]];
  const [first, second] = PASSAGES;
  const half = PASSAGE_WIDTH / 2;
  return [[CORRIDOR_LEFT, first - half], [first + half, second - half], [second + half, right]];
}

function paintTopWall(ink: Ink, top: number, right: number): void {
  const wallTop = top - WALL_HEIGHT;
  for (const [left, end] of wallParts(top, right)) {
    box(ink, BRICK, left - 12, wallTop - ROOF, end - left + 24, ROOF + 6, 4);
    box(ink, '#c98a55', left - 12, wallTop - ROOF, end - left + 24, ROOF - 6, 4);
    box(ink, fade(ink, [0, wallTop], [0, top], '#f8e8c6', '#e3c792'), left, wallTop, end - left, WALL_HEIGHT);
    box(ink, 'rgba(70,40,20,.2)', left, wallTop, end - left, 7);
    box(ink, '#5b706c', left, top - 24, end - left, 24);
    box(ink, '#485b58', left, top - 5, end - left, 5);
    box(ink, 'rgba(60,40,20,.16)', left, top, end - left, 12);
  }
  for (const x of [530, 690 - 10, 1000, 1250, 1340, 1430, 2060, 2170, 2500, 2660]) {
    const isInWall = wallParts(top, right).some(([left, end]) => x - 50 > left && x + 50 < end);
    if (isInWall) paintWindow(ink, x - 36, wallTop + 34);
  }
  paintGuide(ink, 1140, wallTop + 44, '← 1 to 5', '6 to 11 →');
  paintPoster(ink, 1570, wallTop + 34, top);
}

function paintWindow(ink: Ink, x: number, y: number): void {
  box(ink, DARK, x, y, 72, 62, 3);
  for (const pane of [0, 1]) {
    box(ink, fade(ink, [0, y], [0, y + 54], '#fff2c2', '#86b98f'), x + 5 + pane * 33, y + 5, 29, 52);
    shape(ink, 'rgba(255,255,255,.35)', [x + 8 + pane * 33, y + 50], [x + 28 + pane * 33, y + 8], [x + 33 + pane * 33, y + 8], [x + 14 + pane * 33, y + 50]);
  }
  box(ink, '#fff8e4', x - 5, y + 60, 82, 7, 2);
}

/** A small sign that says which way the numbers go. */
function paintGuide(ink: Ink, x: number, y: number, ...lines: string[]): void {
  box(ink, SHADE, x - 48, y + 5, 104, 52, 5);
  box(ink, css(COLOURS.sign), x - 52, y, 104, 52, 5);
  lines.forEach((words, index) => write(ink, words, x, y + 16 + index * 21, 16, FONTS.body, css(COLOURS.cream)));
}

const POSTERS = [
  ['LOST', 'My motivation.', 'If found, keep it.'],
  ['75%', 'It is not a number.', 'It is a lifestyle.'],
  ['QUIET!', 'Second years', 'are sleeping.'],
] as const;

function paintPoster(ink: Ink, x: number, y: number, top: number): void {
  const [heading, ...lines] = POSTERS[CORRIDORS.findIndex((corridor) => corridor.top === top)] ?? POSTERS[0];
  box(ink, SHADE, x - 50, y + 5, 108, 66, 2);
  box(ink, css(COLOURS.cream), x - 54, y, 108, 66, 2);
  write(ink, heading, x, y + 17, 20, FONTS.heading, '#b23c22');
  lines.forEach((words, index) => write(ink, words, x, y + 37 + index * 15, 12, FONTS.body, css(COLOURS.deep)));
}

function write(ink: Ink, words: string, x: number, y: number, size: number, font: string, colour: string): void {
  ink.font = `${size}px ${font}`;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillStyle = colour;
  ink.fillText(words, x, y);
}

function paintDoorSign(ink: Ink, words: string, x: number, y: number): void {
  box(ink, SHADE, x - 70, y + 6, 148, 42, 5);
  box(ink, css(COLOURS.deep), x - 74, y - 2, 148, 46, 6);
  box(ink, css(COLOURS.sign), x - 71, y + 1, 142, 40, 4);
  write(ink, words, x, y + 22, 29, FONTS.heading, css(COLOURS.cream));
}

function paintMat(ink: Ink, x: number, y: number): void {
  box(ink, '#355c52', x - 42, y, 84, 26, 3);
  box(ink, '#4a7a6d', x - 37, y + 4, 74, 18, 2);
}

function paintDoor(ink: Ink, { id, x, corridor }: Room): void {
  const { top } = CORRIDORS[corridor];
  box(ink, DARK, x - 50, top - 102, 100, 102, 3);
  for (const side of [-1, 1]) {
    const left = side < 0 ? x - 44 : x + 1;
    box(ink, fade(ink, [0, top - 96], [0, top], '#e2cfa6', '#c4a878'), left, top - 96, 43, 96);
    box(ink, '#43585c', left + 9, top - 84, 25, 30, 2);
    box(ink, 'rgba(255,255,255,.25)', left + 12, top - 81, 8, 24);
    oval(ink, DARK, x + side * 7, top - 42, 3, 6);
  }
  paintMat(ink, x, top);
  paintDoorSign(ink, `APJ ${id}`, x, top - WALL_HEIGHT + 2);
}

/** These rooms are below the corridor, so we see their roof, with the sign on top. */
function paintLowerRoom(ink: Ink, { id, x, corridor }: Room): void {
  const top = CORRIDORS[corridor].top + CORRIDOR_HEIGHT;
  box(ink, SHADE, x - 168, top + 30, 360, 150, 6);
  box(ink, BRICK, x - 180, top + 14, 360, 146, 6);
  box(ink, '#d9bd88', x - 168, top + 14, 336, 132, 3);
  for (let ridge = x - 140; ridge < x + 160; ridge += 28) box(ink, 'rgba(130,90,50,.2)', ridge, top + 14, 2, 132);
  box(ink, DARK, x - 50, top - 2, 100, 36, 3);
  paintMat(ink, x, top - 26);
  paintDoorSign(ink, `↓ APJ ${id}`, x, top + 40);
  for (const side of [-1, 1]) {
    box(ink, '#1f4f6b', x + side * 122 - 30, top + 70, 60, 50, 3);
    line(ink, '#7fb6c9', 1, [x + side * 122, top + 70], [x + side * 122, top + 120]);
    line(ink, '#7fb6c9', 1, [x + side * 122 - 30, top + 95], [x + side * 122 + 30, top + 95]);
  }
}

/** Whoever is lower down the screen is in front. Always under the thumbstick, which is at 1000. */
export const depthAt = (y: number): number => y / 10;

// ---- Furniture. Each piece is its own picture, so people can stand in front of it or behind it. ----

/** How far each kind stands up above the floor it covers. */
const TALL: Record<Furniture['kind'], number> = { lockers: 72, bench: 26, plant: 46, planter: 34 };
const EDGE = 8;

export function addFurniture(scene: Phaser.Scene, { kind, x, y, width, height }: Furniture): void {
  const name = `apj-${kind}`;
  const tall = TALL[kind];
  makeInkPicture(scene, name, width + EDGE * 2, height + tall + EDGE, (ink) => {
    ink.translate(EDGE, 0);
    FURNITURE_PAINTERS[kind](ink, width, height + tall);
  });
  const bottom = y + height / 2;
  scene.add.image(x, bottom + EDGE, name).setOrigin(0.5, 1).setDepth(depthAt(bottom));
}

const FURNITURE_PAINTERS: Record<Furniture['kind'], (ink: Ink, width: number, height: number) => void> = {
  lockers: (ink, width, height) => {
    box(ink, SHADE, 6, height - 12, width, 18, 5);
    box(ink, '#6f9088', 0, 0, width, 22, 4);
    box(ink, fade(ink, [0, 18], [0, height], '#557a73', '#39564f'), 0, 18, width, height - 18, 3);
    for (const x of [0, width / 3, (width * 2) / 3]) {
      box(ink, 'rgba(0,0,0,.25)', x, 18, 2, height - 20);
      for (const y of [28, 34, 40]) box(ink, '#263d38', x + 8, y, 16, 2);
      oval(ink, css(COLOURS.yellow), x + width / 3 - 7, 62, 2.5);
    }
  },
  bench: (ink, width, height) => {
    box(ink, SHADE, 5, height - 12, width, 16, 6);
    for (const x of [8, width - 16]) box(ink, DARK, x, height - 24, 8, 22);
    box(ink, '#8f4f2a', 0, height - 32, width, 14, 3);
    for (const y of [0, 9]) box(ink, '#c9783f', 0, y, width, 7, 3);
    box(ink, '#d98c50', 0, height - 38, width, 12, 3);
  },
  plant: (ink, width, height) => {
    oval(ink, SHADE, width / 2 + 5, height - 5, 20, 7);
    shape(ink, '#a8522f', [6, height - 32], [width - 6, height - 32], [width - 11, height], [11, height]);
    box(ink, '#c0663d', 3, height - 36, width - 6, 9, 3);
    for (const [x, y] of [[4, 22], [12, 6], [20, 0], [29, 7], [36, 20]] as const) {
      shape(ink, x % 8 ? '#3d8053' : '#5aa368', [width / 2 - 3, height - 34], [x, y], [width / 2 + 5, height - 34]);
    }
  },
  planter: (ink, width, height) => {
    box(ink, SHADE, 6, height - 12, width, 18, 5);
    for (let x = 14; x < width; x += 24) ball(ink, x, 24, 17, ...LEAF);
    for (let x = 20; x < width; x += 24) oval(ink, x % 48 < 24 ? css(COLOURS.yellow) : '#ff8d73', x, 17, 3.5);
    box(ink, fade(ink, [0, 32], [0, height], '#b4623c', '#7d3f26'), 0, 32, width, height - 32, 4);
    box(ink, '#cf7d50', 0, 30, width, 8, 3);
  },
};

// ---- People. All invented. ----

interface Look {
  readonly shirt: string;
  readonly trousers: string;
  readonly skin: string;
  readonly hair: string;
  readonly extra?: 'long hair' | 'cap' | 'glasses' | 'lecturer';
}

const PEOPLE = {
  'crowd-0': { shirt: '#e4694f', trousers: '#2f4858', skin: '#c98a5e', hair: '#2b1a14' },
  'crowd-1': { shirt: '#4f9fc4', trousers: '#3b3f4d', skin: '#e0a878', hair: '#2b1a14', extra: 'long hair' },
  'crowd-2': { shirt: '#f0c65a', trousers: '#41566b', skin: '#b87a50', hair: '#1c1412', extra: 'glasses' },
  'crowd-3': { shirt: '#8d6bb8', trousers: '#2d3a45', skin: '#d99a6c', hair: '#3d2417', extra: 'cap' },
  'crowd-4': { shirt: '#5fae7b', trousers: '#54483d', skin: '#e8b48c', hair: '#2b1a14', extra: 'long hair' },
  'senior-0': { shirt: '#c4482c', trousers: '#27363a', skin: '#c98a5e', hair: '#1c1412', extra: 'cap' },
  'senior-1': { shirt: '#1c6f8c', trousers: '#27363a', skin: '#d99a6c', hair: '#2b1a14', extra: 'long hair' },
  lecturer: { shirt: '#6b5a45', trousers: '#3a332b', skin: '#c98a5e', hair: '#c9c5bd', extra: 'lecturer' },
} as const satisfies Record<string, Look>;
export type PersonName = keyof typeof PEOPLE;

const PERSON = { width: 52, height: 74, feet: 68 } as const;
export const PERSON_ORIGIN = { x: 0.5, y: PERSON.feet / PERSON.height } as const;
export const CROWD_LOOKS = ['crowd-0', 'crowd-1', 'crowd-2', 'crowd-3', 'crowd-4'] as const;

export function personPicture(scene: Phaser.Scene, person: PersonName): string {
  const name = `apj-${person}`;
  makeInkPicture(scene, name, PERSON.width, PERSON.height, (ink) => paintPerson(ink, PEOPLE[person]));
  return name;
}

const darker = (colour: string) => mix(parseInt(colour.slice(1), 16), 0x000000, 0.28);

function paintPerson(ink: Ink, { shirt, trousers, skin, hair, extra }: Look): void {
  const middle = PERSON.width / 2;
  oval(ink, SHADE, middle + 3, PERSON.feet, 17, 5);
  if (extra === 'long hair') box(ink, hair, middle - 14, 14, 28, 28, 10);
  for (const side of [-1, 1]) {
    box(ink, trousers, middle + side * 6 - 4.5, 48, 9, 18, 3);
    box(ink, css(COLOURS.cream), middle + side * 6 - 5, 63, 11, 6, 3);
    box(ink, darker(shirt), middle + side * 14 - 4, 34, 8, 19, 4);
    oval(ink, skin, middle + side * 14, 53, 3.6);
  }
  box(ink, fade(ink, [0, 32], [0, 54], shirt, darker(shirt)), middle - 12, 31, 24, 23, 7);
  oval(ink, skin, middle, 21, 12.5, 12.5);
  shape(ink, hair, [middle - 13, 21], [middle - 12, 11], [middle - 4, 5], [middle + 6, 6], [middle + 13, 13], [middle + 13, 21], [middle + 8, 14], [middle - 6, 14]);
  for (const side of [-1, 1]) oval(ink, DARK, middle + side * 4.6, 23, 1.7, 2.2);

  if (extra === 'cap') {
    box(ink, darker(shirt), middle - 13, 5, 26, 10, 5);
    box(ink, darker(shirt), middle - 4, 11, 21, 4, 2);
  }
  if (extra === 'glasses' || extra === 'lecturer') {
    ink.strokeStyle = DARK;
    ink.lineWidth = 1.6;
    for (const side of [-1, 1]) ink.strokeRect(middle + side * 5 - 4, 19.5, 8, 7);
  }
  if (extra === 'lecturer') {
    line(ink, hair, 3.5, [middle - 5, 29], [middle, 28], [middle + 5, 29]);
    shape(ink, '#b23c22', [middle - 3, 32], [middle + 3, 32], [middle + 2, 46], [middle - 2, 46]);
    // The attendance register. Everyone fears it.
    box(ink, '#7a2f1c', middle + 7, 38, 15, 18, 2);
    box(ink, css(COLOURS.cream), middle + 9.5, 42, 10, 4, 1);
  }
}

/** Just through the door, for the picture of the player going in. */
export const insideOf = (room: Room) => ({ x: room.x, y: doorstep(room).y + (room.wall === 'top' ? -14 : 14) });
