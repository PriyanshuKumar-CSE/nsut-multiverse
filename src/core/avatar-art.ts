import type Phaser from 'phaser';
import { COLOURS, css } from './look';
import { box, fade, inside, line, oval, shape, type Spot } from './ink';
import { FONTS } from './look';
import { makeInkPicture, type Ink } from './picture';
import type { AvatarId } from './player';

/** Which foot is up. */
export type Step = 'standing' | 'left' | 'right';
const STEP_MS = 130;

export function walkingStep(time: number, isWalking: boolean): Step {
  if (!isWalking) return 'standing';
  return Math.floor(time / STEP_MS) % 2 ? 'left' : 'right';
}

// The drawings are 56 x 78, with the feet at y 70. In the Hub they are a little smaller.
const DRAWING = { width: 56, height: 78, feet: 70, middle: 28 } as const;
const HUB_SCALE = 0.86;
export const AVATAR = { width: DRAWING.width * HUB_SCALE, height: DRAWING.height * HUB_SCALE } as const;
/** The player's position is their feet, not the bottom of their shadow. */
export const AVATAR_ORIGIN = { x: 0.5, y: DRAWING.feet / DRAWING.height } as const;

/** Makes the Avatar's picture if needed, and returns its texture name. `size` 1 is for the Hub, and bigger ones are for close up. */
export function avatarPicture(
  scene: Phaser.Scene,
  avatar: AvatarId,
  { step = 'standing', size = 1 }: { step?: Step; size?: number } = {},
): string {
  const texture = `avatar:${avatar}:${step}:${size}`;
  const scale = HUB_SCALE * size;
  makeInkPicture(scene, texture, DRAWING.width * scale, DRAWING.height * scale, (ink) => {
    ink.scale(scale, scale);
    paintAvatar(ink, avatar, step);
  });
  return texture;
}

interface Clothes {
  readonly top: string;
  readonly sleeves: string;
  readonly legs: string;
  readonly shoes?: string;
  readonly skin: string;
  readonly bag?: string;
  readonly hasLongHair?: boolean;
  /** Wings, drawn behind everything. */
  readonly behind?: (ink: Ink, neck: number) => void;
  readonly onTop?: (ink: Ink, neck: number) => void;
  readonly eyes?: (ink: Ink, y: number) => void;
  /** Whatever is on their head. The hair is already there. */
  readonly hat?: (ink: Ink, y: number) => void;
}

const HAIR = '#2b1a14';
const CREAM = css(COLOURS.cream);
const YELLOW = css(COLOURS.yellow);
const MINT = css(COLOURS.mint);
const HEAD = 12.5;
const { middle: MIDDLE } = DRAWING;
const BOTH_SIDES = [-1, 1] as const;

const CLOTHES: Record<AvatarId, Clothes> = {
  // An owl's hood, and eyes that have seen 4 AM.
  'night-owl': {
    top: '#2f7f86', sleeves: '#1d5a63', legs: '#23323f', skin: '#d99a6c',
    hat: (ink, y) => {
      const hood = HEAD + 4;
      ink.strokeStyle = '#2f7f86';
      ink.lineWidth = 5;
      ink.beginPath();
      ink.arc(MIDDLE, y, HEAD + 1.5, 0, Math.PI * 2);
      ink.stroke();
      inside(ink, () => ink.rect(0, 0, DRAWING.width, y - 5), () => oval(ink, '#2f7f86', MIDDLE, y, hood));
      for (const side of BOTH_SIDES) {
        shape(ink, '#2f7f86', [MIDDLE + side * 5, y - HEAD - 2], [MIDDLE + side * 15, y - HEAD - 6], [MIDDLE + side * 14, y - HEAD + 5]);
      }
    },
    eyes: (ink, y) => {
      for (const side of BOTH_SIDES) {
        oval(ink, YELLOW, MIDDLE + side * 5, y, 4.6);
        oval(ink, HAIR, MIDDLE + side * 5, y, 2.4);
      }
    },
  },
  // Pyjamas, bed hair and a sleeping mask pushed up.
  procrastinator: {
    top: '#a9d6e5', sleeves: '#7fb4c9', legs: '#a9d6e5', shoes: '#ff9fb2', skin: '#e8b48c',
    onTop: (ink, neck) => {
      for (const x of [20, 27, 34]) box(ink, '#ffffff', x, neck + 2, 2, 19);
    },
    hat: (ink, y) => {
      for (const [x, up] of [[-9, 14], [0, 18], [9, 15]] as const) {
        line(ink, HAIR, 4, [MIDDLE + x * 0.7, y - HEAD + 3], [MIDDLE + x, y - up]);
      }
      box(ink, '#ff9fb2', MIDDLE - HEAD, y - 8, HEAD * 2, 7, 3.5);
    },
    eyes: (ink, y) => {
      for (const side of BOTH_SIDES) line(ink, HAIR, 1.8, [MIDDLE + side * 5 - 2.5, y + 1], [MIDDLE + side * 5 + 2.5, y + 1]);
    },
  },
  // Headphones, glasses and a hoodie with < > on it.
  coder: {
    top: '#2b3440', sleeves: '#1c232c', legs: '#3c5a78', skin: '#c98a5e', bag: MINT,
    onTop: (ink, neck) => {
      line(ink, MINT, 2, [25, neck + 9], [22, neck + 12], [25, neck + 15]);
      line(ink, MINT, 2, [31, neck + 9], [34, neck + 12], [31, neck + 15]);
    },
    hat: (ink, y) => {
      ink.strokeStyle = MINT;
      ink.lineWidth = 3;
      ink.beginPath();
      ink.arc(MIDDLE, y, HEAD + 3, Math.PI, 0);
      ink.stroke();
      for (const side of BOTH_SIDES) box(ink, MINT, MIDDLE + side * (HEAD + 1) - 3.5, y - 4, 7, 12, 3);
    },
    eyes: (ink, y) => {
      paintEyes(ink, y);
      ink.strokeStyle = CREAM;
      ink.lineWidth = 1.5;
      for (const side of BOTH_SIDES) ink.strokeRect(MIDDLE + side * 5 - 4, y - 3.5, 8, 7);
    },
  },
  // A beret and a shirt with evidence on it.
  artist: {
    top: '#fff1d6', sleeves: '#e4cfa4', legs: '#4c6f73', skin: '#e0a878', hasLongHair: true,
    onTop: (ink, neck) => {
      for (const [x, y, paint] of [[22, 6, '#ff7d5c'], [33, 9, '#2f9fb0'], [26, 15, YELLOW]] as const) oval(ink, paint, x, neck + y, 3);
    },
    hat: (ink, y) => {
      oval(ink, '#d6452f', MIDDLE - 2, y - 10, HEAD + 4, 6.3, -0.16);
      box(ink, '#d6452f', MIDDLE - 1, y - 18, 3, 5, 1);
    },
  },
  // A headband, and a jersey from the one match they played.
  athlete: {
    top: '#ff7d5c', sleeves: '#d65a3c', legs: '#12333a', skin: '#b87a50',
    onTop: (ink, neck) => {
      ink.font = `14px ${FONTS.heading}`;
      ink.textAlign = 'center';
      ink.fillStyle = CREAM;
      ink.fillText('7', MIDDLE, neck + 16);
    },
    hat: (ink, y) => box(ink, CREAM, MIDDLE - HEAD, y - 6.5, HEAD * 2, 5, 2),
  },
  // Butterfly wings and sunglasses.
  'social-butterfly': {
    top: YELLOW, sleeves: '#dba21e', legs: '#7d3f5e', skin: '#dca37a', bag: '#ff7d5c', hasLongHair: true,
    behind: (ink, neck) => {
      for (const side of BOTH_SIDES) {
        oval(ink, '#c98be0', MIDDLE + side * 16, neck + 1, 9, 12, side * 0.4);
        oval(ink, YELLOW, MIDDLE + side * 14, neck + 16, 6, 7, side * -0.4);
        oval(ink, CREAM, MIDDLE + side * 17, neck - 1, 3, 4);
      }
    },
    eyes: (ink, y) => {
      for (const side of BOTH_SIDES) box(ink, '#101a1c', MIDDLE + side * 6 - 5, y - 4, 10, 8, 3);
      line(ink, '#101a1c', 2, [MIDDLE - 2, y - 2], [MIDDLE + 2, y - 2]);
    },
  },
};

function paintAvatar(ink: Ink, avatar: AvatarId, step: Step): void {
  oval(ink, 'rgba(20,48,52,.32)', 31, 71, 17, 5);
  const person = document.createElement('canvas');
  const { a: scale } = ink.getTransform();
  person.width = DRAWING.width * scale;
  person.height = DRAWING.height * scale;
  const sketch = person.getContext('2d');
  if (!sketch) throw new Error('The Avatar could not be drawn');
  sketch.scale(scale, scale);
  paintPerson(sketch, CLOTHES[avatar], step);

  // Light from the left, only where there is a person.
  sketch.globalCompositeOperation = 'source-atop';
  const light = fade(sketch, [12, 0], [46, 14], 'rgba(255,245,210,.28)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.34)');
  box(sketch, light, 0, 0, DRAWING.width, DRAWING.height);
  ink.drawImage(person, 0, 0, DRAWING.width, DRAWING.height);
}

function paintPerson(ink: Ink, clothes: Clothes, step: Step): void {
  const isWalking = step !== 'standing';
  const neck = isWalking ? 35.5 : 37;
  const head = neck - HEAD + 1;
  const lifted = { left: step === 'left' ? 4 : 0, right: step === 'right' ? 4 : 0 };
  const { top, sleeves, legs, shoes = CREAM, skin, bag } = clothes;

  clothes.behind?.(ink, neck);
  if (clothes.hasLongHair) box(ink, HAIR, MIDDLE - HEAD - 1, head - 4, HEAD * 2 + 2, HEAD + 12, 7);
  if (bag) box(ink, bag, MIDDLE - 14, neck + 3, 28, 20, 6);
  for (const [x, up] of [[-6, lifted.left], [6, lifted.right]] as const) {
    box(ink, legs, MIDDLE + x - 5, 54, 10, 14 - up, 3);
    box(ink, shoes, MIDDLE + x - 6, 65 - up, 12, 6, 3);
  }
  // Each arm swings with the other side's leg.
  for (const [side, swing] of [[-1, lifted.right / 2], [1, lifted.left / 2]] as const) {
    box(ink, sleeves, MIDDLE + side * 11 - 4, neck + 4 + swing, 8, 18, 4);
    oval(ink, skin, MIDDLE + side * 11, neck + 23 + swing, 3.6);
  }
  box(ink, top, MIDDLE - 11, neck, 22, 22, 8);
  if (bag) for (const x of [-9, 6]) box(ink, bag, MIDDLE + x, neck, 3, 14);
  clothes.onTop?.(ink, neck);

  oval(ink, skin, MIDDLE, head, HEAD, HEAD + 0.5);
  for (const side of BOTH_SIDES) oval(ink, 'rgba(255,110,90,.28)', MIDDLE + side * 7.5, head + 5, 3, 2);
  inside(ink, () => ink.rect(0, 0, DRAWING.width, head - 2.7), () => oval(ink, HAIR, MIDDLE, head - 1, HEAD + 1.2, HEAD + 1.6));
  clothes.hat?.(ink, head);
  (clothes.eyes ?? paintEyes)(ink, head + 2);
  const smile: Spot[] = [[MIDDLE - 2.5, head + 7.2], [MIDDLE, head + 8.2], [MIDDLE + 2.5, head + 7.2]];
  line(ink, '#7a3a2a', 1.6, ...smile);
}

function paintEyes(ink: Ink, y: number): void {
  for (const side of BOTH_SIDES) oval(ink, HAIR, MIDDLE + side * 5, y, 1.9, 2.4);
}
