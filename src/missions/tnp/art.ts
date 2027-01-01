// The HR, close up. She is drawn in code, once for each face, at twice her size so she stays sharp.

import { COLOURS, FONTS, css } from '../../core/look';
import { makeInkPicture, type Ink } from '../../core/picture';
import type { Mood } from './questions';

export type HrFace = Mood | 'neutral' | 'happy' | 'shocked';

const SHARPNESS = 2;
/** Use this as the scale of every picture made here. */
export const ART_SCALE = 1 / SHARPNESS;

const INK = '#2b1a10';
const HR_SKIN = '#d99a6c';
const BLAZER = css(COLOURS.sign);
const LAPELS = '#1c6f8c';

/** Makes the HR's faces. Pictures that already exist are kept, so retries are quick. */
export function makeFaces(scene: Phaser.Scene): void {
  for (const face of Object.keys(FACES) as HrFace[]) {
    draw(scene, `tnp-hr-${face}`, 220, 220, (ink) => paintHr(ink, FACES[face]));
  }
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
  ink.font = `${size}px ${FONTS.body}`;
  ink.textAlign = 'center';
  lines.forEach((line, index) => ink.fillText(line, x, y + index * size * 1.25));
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
  // A teal blazer that has seen many budgets.
  shape(ink, BLAZER, [22, 220], [34, 172], [84, 150], [136, 150], [186, 172], [198, 220]);
  shape(ink, '#ffffff', [90, 150], [130, 150], [110, 206]);
  shape(ink, LAPELS, [84, 149], [110, 210], [76, 184]);
  shape(ink, LAPELS, [136, 149], [110, 210], [144, 184]);
  box(ink, '#c4855a', 95, 128, 30, 32, 8);
  curve(ink, css(COLOURS.mint), 4, 90, 154, 72, 204, 6);
  box(ink, '#ffffff', 58, 196, 28, 24, 3);
  words(ink, BLAZER, 11, 72, 212, 'HR');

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
