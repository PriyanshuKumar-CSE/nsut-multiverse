import type Phaser from 'phaser';
import { box, fade, inside, line, oval, shape, type Spot } from '../../core/ink';
import { COLOURS, FONTS, css } from '../../core/look';
import { makeInkPicture, type Ink } from '../../core/picture';
import { SCREEN } from '../../core/screen';
import { ITEM_TYPES, type ItemType } from './logic';

// The canteen, seen from behind its counter.

const { width: WIDTH, height: HEIGHT } = SCREEN;
const CREAM = css(COLOURS.cream);
const MIDDLE = WIDTH / 2;

/** From back to front. */
export const LAYER = { crowd: 10, counter: 20, onCounter: 22, bubble: 25, player: 30, worktop: 40, hud: 60, message: 70 } as const;

/** The counter's far and near edges, and where the worktop begins. */
export const COUNTER = { far: 232, near: 304 } as const;
export const WORKTOP_TOP = 330;

export const STUDENTS = [1, 2, 3, 4, 5] as const;
export type Student = (typeof STUDENTS)[number];
const STUDENT = { width: 110, height: 130, sharpness: 2 } as const;

const FOLDER = 'assets/missions/canteen/';

export const itemPicture = (item: ItemType | 'samosa'): string => `canteen-${item}`;

export function loadPictures(scene: Phaser.Scene): void {
  for (const item of [...ITEM_TYPES, 'samosa'] as const) scene.load.svg(itemPicture(item), `${FOLDER}${item}.svg`, { scale: 2 });
  for (const student of STUDENTS) scene.load.svg(`canteen-flat-${student}`, `${FOLDER}student-${student}.svg`, { scale: STUDENT.sharpness });
}

/** A student without a face, lit from the left like the Avatars. Returns the texture's name. */
export function studentPicture(scene: Phaser.Scene, student: Student): string {
  const texture = `canteen-student-${student}`;
  const [width, height] = [STUDENT.width * STUDENT.sharpness, STUDENT.height * STUDENT.sharpness];
  makeInkPicture(scene, texture, width, height, (ink) => {
    ink.drawImage(scene.textures.get(`canteen-flat-${student}`).getSourceImage() as HTMLImageElement, 0, 0, width, height);
    ink.globalCompositeOperation = 'source-atop';
    box(ink, fade(ink, [width * 0.15, 0], [width * 0.85, height * 0.2], 'rgba(255,245,210,.26)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.32)'), 0, 0, width, height);
  });
  return texture;
}

/** Everything behind the counter. */
export function roomPicture(scene: Phaser.Scene): string {
  makeInkPicture(scene, 'canteen-room', WIDTH, HEIGHT, (ink) => {
    const floor = 176;
    box(ink, fade(ink, [0, 0], [0, floor], '#f3dfb6', '#e6c98f'), 0, 0, WIDTH, floor);
    for (const x of [40, 700]) paintWindow(ink, x, 62, 220, 84);
    paintMenu(ink, 356, 58, 248, 92);
    // Wood along the bottom of the wall.
    box(ink, fade(ink, [0, 146], [0, floor], '#b8743f', '#8f5530'), 0, 148, WIDTH, floor - 148);
    box(ink, '#d9985a', 0, 146, WIDTH, 5);
    for (let x = 30; x < WIDTH; x += 60) box(ink, 'rgba(60,30,15,.18)', x, 153, 2, floor - 153);

    box(ink, fade(ink, [0, floor], [0, 330], '#cfae78', '#a8814f'), 0, floor, WIDTH, HEIGHT - floor);
    const vanish: Spot = [MIDDLE, 40];
    for (let x = -1500; x <= 2460; x += 130) line(ink, 'rgba(110,75,40,.22)', 1.5, along(vanish, [x, HEIGHT], floor), [x, HEIGHT]);
    for (const y of [183, 194, 210, 232, 262]) line(ink, 'rgba(110,75,40,.22)', 1.5, [0, y], [WIDTH, y]);
    for (const x of [150, 480, 810]) paintTable(ink, x, 184);
    for (const x of [175, 480, 785]) paintLamp(ink, x);
    // Dark where the player stands.
    box(ink, fade(ink, [0, COUNTER.near], [0, WORKTOP_TOP + 10], '#3a2418', '#54351f'), 0, COUNTER.near, WIDTH, HEIGHT - COUNTER.near);
  });
  return 'canteen-room';
}

/** The place at height `y` on the line between two others. */
const along = ([x1, y1]: Spot, [x2, y2]: Spot, y: number): Spot => [x1 + ((x2 - x1) * (y - y1)) / (y2 - y1), y];

function paintWindow(ink: Ink, x: number, y: number, width: number, height: number): void {
  box(ink, '#8f5530', x - 7, y - 7, width + 14, height + 16, 5);
  inside(ink, () => ink.rect(x, y, width, height), () => {
    box(ink, fade(ink, [0, y], [0, y + height], '#7dbfc2', '#d9ecd8'), x, y, width, height);
    for (let tree = 0; tree < 7; tree++) {
      const size = 20 + 7 * Math.abs(Math.sin(tree * 2.3 + x));
      const at = x + tree * 38;
      const leaves = ink.createRadialGradient(at - size * 0.4, y + height - size, 2, at, y + height - 6, size);
      leaves.addColorStop(0, '#8cc06c');
      leaves.addColorStop(1, '#336f4a');
      oval(ink, leaves, at, y + height - 6, size);
    }
    shape(ink, 'rgba(255,255,255,.2)', [x + 20, y], [x + 62, y], [x + 22, y + height], [x - 20, y + height]);
  });
  box(ink, '#a9683c', x + width / 2 - 3, y, 6, height);
  box(ink, '#c98a52', x - 11, y + height + 2, width + 22, 7, 3);
}

function paintMenu(ink: Ink, x: number, y: number, width: number, height: number): void {
  box(ink, '#8f5530', x - 6, y - 6, width + 12, height + 12, 8);
  box(ink, fade(ink, [0, y], [0, y + height], '#1d4a53', '#12333a'), x, y, width, height, 4);
  ink.textAlign = 'center';
  ink.fillStyle = css(COLOURS.yellow);
  ink.font = `26px ${FONTS.heading}`;
  ink.fillText('NSUT CANTEEN', x + width / 2, y + 60);
  ink.fillStyle = CREAM;
  ink.font = `14px ${FONTS.body}`;
  ink.fillText('Everything is ready in two minutes', x + width / 2, y + 80);
}

function paintTable(ink: Ink, x: number, y: number): void {
  oval(ink, 'rgba(60,30,15,.25)', x, y + 26, 74, 8);
  for (const side of [-1, 1]) {
    box(ink, '#6e452a', x + side * 48 - 3, y + 4, 6, 22, 2);
    oval(ink, '#2f7f86', x + side * 84, y + 12, 14, 5);
    box(ink, '#1d4a53', x + side * 84 - 2, y + 14, 4, 14);
  }
  shape(ink, fade(ink, [x - 60, 0], [x + 60, 0], '#e0a062', '#b8743f'), [x - 52, y - 6], [x + 52, y - 6], [x + 66, y + 6], [x - 66, y + 6]);
  box(ink, '#8f5530', x - 66, y + 6, 132, 4);
}

function paintLamp(ink: Ink, x: number): void {
  line(ink, '#54351f', 2, [x, 0], [x, 14]);
  const glow = ink.createRadialGradient(x, 32, 4, x, 70, 130);
  glow.addColorStop(0, 'rgba(255,232,160,.5)');
  glow.addColorStop(1, 'rgba(255,232,160,0)');
  shape(ink, glow, [x - 26, 34], [x + 26, 34], [x + 120, 210], [x - 120, 210]);
  shape(ink, fade(ink, [x - 26, 0], [x + 26, 0], '#ff9d77', '#b8432c'), [x - 9, 12], [x + 9, 12], [x + 27, 34], [x - 27, 34]);
  oval(ink, '#ffe9a8', x, 35, 20, 4);
}

/** A long wooden table top, seen a little from above. */
function paintTop(ink: Ink, width: number, height: number, lip: number, light: string, dark: string): void {
  const top = height - lip;
  box(ink, fade(ink, [0, 0], [0, top], light, dark), 0, 0, width, top);
  for (let x = -900; x <= width + 900; x += 150) line(ink, 'rgba(90,50,25,.2)', 1.6, along([MIDDLE, -260], [x, top], 0), [x, top]);
  box(ink, 'rgba(255,240,205,.55)', 0, 0, width, 3);
  box(ink, fade(ink, [0, top], [0, height], '#9a5d33', '#6e3f22'), 0, top, width, lip);
  box(ink, 'rgba(255,225,170,.5)', 0, top, width, 2);
}

export function counterPicture(scene: Phaser.Scene): string {
  makeInkPicture(scene, 'canteen-counter', WIDTH, COUNTER.near - COUNTER.far + 14, (ink) => paintTop(ink, WIDTH, COUNTER.near - COUNTER.far + 14, 14, '#eab87c', '#cf8f52'));
  return 'canteen-counter';
}

/** The steel top where the food is cooked. */
export function worktopPicture(scene: Phaser.Scene): string {
  makeInkPicture(scene, 'canteen-worktop', WIDTH, HEIGHT - WORKTOP_TOP, (ink) => {
    const height = HEIGHT - WORKTOP_TOP;
    box(ink, fade(ink, [0, 0], [WIDTH, height], '#b9cbc9', '#e2ebe4', '#9fb5b4', '#c5d4d0'), 0, 0, WIDTH, height);
    box(ink, 'rgba(255,255,255,.75)', 0, 0, WIDTH, 3);
    box(ink, 'rgba(20,48,52,.16)', 0, 3, WIDTH, 3);
  });
  return 'canteen-worktop';
}

/** A steel tray, 150 x 46. */
export function trayPicture(scene: Phaser.Scene): string {
  makeInkPicture(scene, 'canteen-tray', 300, 92, (ink) => {
    ink.scale(2, 2);
    oval(ink, 'rgba(60,30,15,.3)', 79, 28, 70, 16);
    shape(ink, '#7f9594', [18, 5], [132, 5], [148, 40], [2, 40]);
    shape(ink, fade(ink, [0, 0], [150, 0], '#f1f6f2', '#b7c9c7'), [18, 3], [132, 3], [147, 36], [3, 36]);
    shape(ink, fade(ink, [0, 0], [150, 0], '#c3d3d0', '#dfe9e4'), [24, 7], [126, 7], [137, 32], [13, 32]);
  });
  return 'canteen-tray';
}

// ---- Buttons and bubbles. As pictures, because drawing round corners again in every frame is slow on phones. ----

const SHARP = 2;

function sharpPicture(scene: Phaser.Scene, name: string, width: number, height: number, paint: (ink: Ink) => void): string {
  makeInkPicture(scene, name, width * SHARP, height * SHARP, (ink) => {
    ink.scale(SHARP, SHARP);
    paint(ink);
  });
  return name;
}

/** Show the pictures below at this scale. */
export const SHARP_SCALE = 1 / SHARP;
export const STATION = { width: 220, height: 84, lip: 5, ring: 4 } as const;

/** The back of a station button, with room for a ring around it. */
export function stationPicture(scene: Phaser.Scene, isReady: boolean, isNeeded: boolean): string {
  const { width, height, lip, ring } = STATION;
  return sharpPicture(scene, `canteen-station-${isReady}-${isNeeded}`, width + ring * 2, height + lip + ring * 2, (ink) => {
    if (isNeeded || isReady) box(ink, isNeeded ? css(COLOURS.yellow) : CREAM, 0, 0, width + ring * 2, height + lip + ring * 2, 18);
    box(ink, isReady ? '#3d9c80' : css(COLOURS.panelEdge), ring, ring, width, height + lip, 14);
    box(ink, css(isReady ? COLOURS.mint : COLOURS.panel), ring, ring, width, height, 14);
    oval(ink, isReady ? 'rgba(255,245,220,.55)' : 'rgba(255,245,220,.14)', ring + 40, ring + height / 2, 36);
    box(ink, isReady ? CREAM : css(COLOURS.yellow), ring + 185, ring + 6, 26, 28, 7);
  });
}

export const BUBBLE = { width: 196, height: 96, tail: 14, edge: 4 } as const;

export function bubblePicture(scene: Phaser.Scene, isChosen: boolean): string {
  const { width, height, tail, edge } = BUBBLE;
  return sharpPicture(scene, `canteen-bubble-${isChosen}`, width + tail * 2, height + 12, (ink) => {
    const paper = isChosen ? CREAM : '#eee0bd';
    const middle = height / 2;
    box(ink, 'rgba(58,36,24,.28)', tail + 2, 6, width, height, 14);
    if (isChosen) box(ink, css(COLOURS.yellow), tail - edge / 2, 0, width + edge, height + edge, 16);
    shape(ink, paper, [tail + 4, middle], [tail + 4, middle + 20], [1, middle + 14]);
    box(ink, paper, tail + edge / 2, edge, width - edge, height - edge, 12);
  });
}

/** Behind the letter of a key, or a tick. */
export function chipPicture(scene: Phaser.Scene, isDone: boolean): string {
  return sharpPicture(scene, `canteen-chip-${isDone}`, 26, 28, (ink) => box(ink, css(isDone ? COLOURS.mint : COLOURS.yellow), 0, 0, 26, 28, 7));
}

/** Behind the number of a tray. */
export function badgePicture(scene: Phaser.Scene): string {
  return sharpPicture(scene, 'canteen-badge', 30, 36, (ink) => {
    box(ink, css(COLOURS.panelEdge), 0, 3, 30, 33, 8);
    box(ink, css(COLOURS.panel), 0, 0, 30, 32, 8);
  });
}

/** Under the tray that is being filled. */
export function trayRingPicture(scene: Phaser.Scene): string {
  return sharpPicture(scene, 'canteen-tray-ring', 168, 54, (ink) => shape(ink, css(COLOURS.yellow), [16, 0], [152, 0], [168, 54], [0, 54]));
}
