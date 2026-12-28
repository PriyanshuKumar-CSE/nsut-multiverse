// All the pictures. Your Mission doesn't need a file like this: you can load image files in preload() instead.
// These are drawn in code, once each, at twice their size so they stay sharp.

import { makeInkPicture, type Ink } from '../../core/picture';
import { SCREEN } from '../../core/screen';
import type { Mood } from './questions';

export type HrFace = Mood | 'neutral' | 'happy' | 'shocked';

const SHARPNESS = 2;
/** Use this as the scale of every picture made here. */
export const ART_SCALE = 1 / SHARPNESS;

const INK = '#2b1a10';
const HR_SKIN = '#d99a6c';

/** The people at the table. The first is the player. */
const STUDENTS = [
  { shirt: '#ffffff', skin: '#e0a878', hair: '#2b1a10', style: 'messy' },
  { shirt: '#ff7a5a', skin: '#c98a5e', hair: '#1d1238', style: 'spiky' },
  { shirt: '#5ac8ff', skin: '#e8b48c', hair: '#4a2c17', style: 'flat' },
  { shirt: '#8be35a', skin: '#b87a50', hair: '#1d1238', style: 'long' },
  { shirt: '#30343f', skin: '#dca37a', hair: '#5a3a1e', style: 'slick' },
] as const;
type Student = (typeof STUDENTS)[number];

/** Makes every picture. Pictures that already exist are kept, so retries are quick. */
export function makeArt(scene: Phaser.Scene): void {
  draw(scene, 'tnp-office', SCREEN.width, 320, paintOffice);
  draw(scene, 'tnp-desk', SCREEN.width, 56, paintDesk);
  for (const face of Object.keys(FACES) as HrFace[]) {
    draw(scene, `tnp-hr-${face}`, 220, 220, (ink) => paintHr(ink, FACES[face]));
  }
  STUDENTS.forEach((student, index) => {
    draw(scene, `tnp-student-${index}`, 120, 170, (ink) => paintStudent(ink, student, index === 0));
  });
}

function draw(scene: Phaser.Scene, name: string, width: number, height: number, paint: (ink: Ink) => void): void {
  makeInkPicture(scene, name, width * SHARPNESS, height * SHARPNESS, (ink) => {
    ink.scale(SHARPNESS, SHARPNESS);
    ink.lineCap = 'round';
    paint(ink);
  });
}

function box(ink: Ink, colour: string, x: number, y: number, width: number, height: number, corner = 0): void {
  ink.fillStyle = colour;
  ink.beginPath();
  ink.roundRect(x, y, width, height, corner);
  ink.fill();
}

function oval(ink: Ink, colour: string, x: number, y: number, width: number, height: number): void {
  ink.fillStyle = colour;
  ink.beginPath();
  ink.ellipse(x, y, width / 2, height / 2, 0, 0, Math.PI * 2);
  ink.fill();
}

function shape(ink: Ink, colour: string, ...points: [x: number, y: number][]): void {
  ink.fillStyle = colour;
  ink.beginPath();
  for (const [x, y] of points) ink.lineTo(x, y);
  ink.fill();
}

/** A line, bent towards `bend` pixels below its middle. */
function curve(ink: Ink, colour: string, thick: number, x1: number, y1: number, x2: number, y2: number, bend = 0): void {
  ink.strokeStyle = colour;
  ink.lineWidth = thick;
  ink.beginPath();
  ink.moveTo(x1, y1);
  ink.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + bend, x2, y2);
  ink.stroke();
}

function words(ink: Ink, colour: string, size: number, x: number, y: number, ...lines: string[]): void {
  ink.fillStyle = colour;
  ink.font = `bold ${size}px monospace`;
  ink.textAlign = 'center';
  lines.forEach((line, index) => ink.fillText(line, x, y + index * size * 1.25));
}

function paintOffice(ink: Ink): void {
  const wall = ink.createLinearGradient(0, 0, 0, 320);
  wall.addColorStop(0, '#2d5a6b');
  wall.addColorStop(1, '#3f7f86');
  ink.fillStyle = wall;
  ink.fillRect(0, 0, SCREEN.width, 320);
  for (let x = 0; x < SCREEN.width; x += 80) box(ink, 'rgba(255,255,255,.04)', x, 0, 40, 320);

  // A window with a view of a career.
  box(ink, '#e9dfc9', 340, 66, 210, 134, 4);
  box(ink, '#f7b267', 348, 74, 194, 118);
  oval(ink, '#ffe08a', 500, 112, 40, 40);
  for (const [x, height] of [[356, 60], [388, 88], [420, 48], [452, 74], [488, 40], [514, 66]] as const) {
    box(ink, '#4a3f7a', x, 192 - height, 26, height);
    for (let y = 198 - height; y < 184; y += 14) box(ink, '#ffd84d', x + 5, y, 5, 6);
  }
  box(ink, '#e9dfc9', 442, 70, 6, 126);

  box(ink, '#1d1238', 604, 72, 150, 96, 3);
  words(ink, '#ffd84d', 13, 679, 98, 'TEAMWORK');
  words(ink, '#ffffff', 11, 679, 122, 'Blaming others,', 'together.');

  box(ink, '#c99a4a', 26, 66, 74, 58, 2);
  box(ink, '#fff8e6', 31, 71, 64, 48);
  words(ink, INK, 9, 63, 88, 'BEST HR', '(given by', 'myself)');
}

function paintDesk(ink: Ink): void {
  box(ink, '#a8693a', 0, 0, SCREEN.width, 14);
  box(ink, '#7a4726', 0, 14, SCREEN.width, 42);
  for (let x = 30; x < SCREEN.width; x += 150) curve(ink, '#6a3b1e', 2, x, 34, x + 90, 32, 6);
}

interface Face {
  /** How far each eyebrow is raised, at its outer and inner end. */
  readonly brows: readonly [left: readonly [number, number], right: readonly [number, number]];
  /** How open the eyes are, from 0 to 1. */
  readonly eyes: number;
  /** How far the eyes look to the right. */
  readonly look: number;
  readonly mouth: 'line' | 'smile' | 'grin' | 'open' | 'smirk' | 'yawn';
}

const FACES: Record<HrFace, Face> = {
  neutral: { brows: [[0, 0], [0, 0]], eyes: 0.8, look: 3, mouth: 'line' },
  corporate: { brows: [[5, 7], [5, 7]], eyes: 1, look: 0, mouth: 'grin' },
  bored: { brows: [[-3, 1], [-3, 1]], eyes: 0.35, look: -4, mouth: 'yawn' },
  suspicious: { brows: [[2, -7], [12, 8]], eyes: 0.5, look: 5, mouth: 'smirk' },
  happy: { brows: [[8, 8], [8, 8]], eyes: 0.9, look: 2, mouth: 'smile' },
  shocked: { brows: [[12, 14], [12, 14]], eyes: 1.25, look: 2, mouth: 'open' },
};

// The card picture, card.svg, is a copy of the suspicious face.
function paintHr(ink: Ink, face: Face): void {
  // A purple blazer that has seen many budgets.
  shape(ink, '#5b2f91', [22, 220], [34, 172], [84, 150], [136, 150], [186, 172], [198, 220]);
  shape(ink, '#ffffff', [90, 150], [130, 150], [110, 206]);
  shape(ink, '#7a45b8', [84, 149], [110, 210], [76, 184]);
  shape(ink, '#7a45b8', [136, 149], [110, 210], [144, 184]);
  box(ink, '#c4855a', 95, 128, 30, 32, 8);
  curve(ink, '#7df9c9', 4, 90, 154, 72, 204, 6);
  box(ink, '#ffffff', 58, 196, 28, 24, 3);
  words(ink, '#5b2f91', 11, 72, 212, 'HR');

  // The bun holds all the company secrets.
  oval(ink, '#3a2030', 110, 22, 46, 38);
  oval(ink, '#3a2030', 110, 74, 124, 112);
  oval(ink, HR_SKIN, 110, 92, 100, 104);
  shape(ink, '#3a2030', [62, 76], [70, 44], [110, 32], [150, 44], [158, 76], [128, 56], [96, 58]);
  oval(ink, '#ffd84d', 59, 110, 8, 12);
  oval(ink, '#ffd84d', 161, 110, 8, 12);

  for (const [side, x] of [[0, 88], [1, 132]] as const) {
    const [outer, inner] = face.brows[side];
    const out = side === 0 ? -14 : 14;
    curve(ink, '#3a2030', 5, x + out, 74 - outer, x - out, 74 - inner, -3);
    const open = 20 * face.eyes;
    oval(ink, '#ffffff', x, 93, 26, open);
    oval(ink, INK, x + face.look, 93, 9, Math.min(11, open));
    ink.strokeStyle = '#ff5a7a';
    ink.lineWidth = 4;
    ink.beginPath();
    ink.roundRect(x - 19, 79, 38, 29, 10);
    ink.stroke();
  }
  curve(ink, '#ff5a7a', 4, 107, 90, 113, 90, -3);
  curve(ink, '#b06f45', 3, 110, 102, 113, 113, 2);
  paintMouth(ink, face.mouth);
}

function paintMouth(ink: Ink, mouth: Face['mouth']): void {
  const lips = '#8a2f3f';
  if (mouth === 'line') curve(ink, lips, 4, 98, 126, 122, 126);
  if (mouth === 'smirk') curve(ink, lips, 4, 98, 128, 124, 122, 4);
  if (mouth === 'open') oval(ink, '#5a1524', 110, 128, 20, 24);
  if (mouth === 'yawn') {
    oval(ink, '#5a1524', 110, 128, 26, 16);
    oval(ink, '#e0707f', 110, 133, 14, 6);
  }
  if (mouth === 'smile') {
    shape(ink, '#5a1524', [92, 120], [128, 120], [122, 134], [110, 138], [98, 134]);
    box(ink, '#ffffff', 95, 120, 30, 5);
  }
  if (mouth === 'grin') {
    // Far too many teeth.
    box(ink, '#ffffff', 86, 118, 48, 16, 7);
    for (let x = 92; x < 134; x += 6) curve(ink, '#c9ccd6', 1, x, 119, x, 133);
    curve(ink, lips, 3, 86, 119, 134, 119, 1);
    curve(ink, lips, 3, 86, 130, 134, 130, 12);
  }
}

function paintStudent(ink: Ink, { shirt, skin, hair, style }: Student, isPlayer: boolean): void {
  if (style === 'long') box(ink, hair, 24, 26, 72, 92, 30);
  shape(ink, shirt, [8, 170], [16, 124], [46, 108], [74, 108], [104, 124], [112, 170]);
  box(ink, skin, 50, 94, 20, 22, 6);
  oval(ink, skin, 60, 64, 66, 74);
  paintHair(ink, hair, style);

  for (const x of [47, 73]) {
    oval(ink, '#ffffff', x, 64, 16, isPlayer ? 18 : 13);
    oval(ink, INK, x + (isPlayer ? -3 : 2), 65, 7, 8);
    curve(ink, hair, 3, x - 8, isPlayer ? 50 : 53, x + 8, isPlayer ? 48 : 53, -2);
  }
  if (isPlayer) {
    // Dad's tie, and one honest drop of sweat.
    curve(ink, INK, 3, 52, 86, 70, 86, -5);
    shape(ink, '#d93a4f', [50, 108], [70, 108], [66, 120], [78, 166], [60, 170], [42, 166], [54, 120]);
    shape(ink, '#7fd4ff', [96, 38], [102, 52], [96, 58], [90, 52]);
  } else {
    oval(ink, '#5a1524', 60, 84, 24, 16);
    box(ink, '#ffffff', 52, 77, 16, 4, 2);
  }
}

function paintHair(ink: Ink, hair: string, style: Student['style']): void {
  if (style === 'spiky') {
    shape(ink, hair, [26, 52], [24, 22], [38, 32], [44, 10], [58, 26], [72, 8], [80, 30], [96, 20], [94, 52], [76, 38], [44, 38]);
  } else if (style === 'slick') {
    shape(ink, hair, [26, 54], [30, 26], [60, 16], [92, 28], [94, 54], [84, 36], [40, 36]);
    curve(ink, '#ffffff55', 3, 44, 28, 76, 28, -6);
  } else {
    shape(ink, hair, [26, 56], [30, 28], [60, 18], [90, 28], [94, 56], [80, 42], [40, 42]);
    if (style === 'messy') {
      shape(ink, hair, [48, 24], [40, 6], [58, 18], [66, 4], [70, 20], [84, 12], [80, 30]);
    }
  }
}
