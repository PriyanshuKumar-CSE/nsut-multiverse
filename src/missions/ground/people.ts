import type Phaser from 'phaser';
import { AVATAR, avatarPicture, type Step } from '../../core/avatar-art';
import { COLOURS, css } from '../../core/look';
import { box, fade, inside, line, oval, shape } from '../../core/ink';
import { makeInkPicture, type Ink } from '../../core/picture';
import type { AvatarId } from '../../core/player';

// People and the dog, in the same style as the Avatars. Every picture is 56 x 78, with the feet at y 70.

const PICTURE = { width: 56, height: 78, middle: 28 } as const;
/** How tall a picture is on the ground, in metres. The person in it is about 1.75 m. */
export const PICTURE_METRES = 2.2;
const HEAD = 12.5;
const HAIR = '#2b1a14';
const CREAM = css(COLOURS.cream);
const YELLOW = css(COLOURS.yellow);
const SIDES = [-1, 1] as const;

export type Pose = Step | 'gloves' | 'dive';

/** What covers the back of each Avatar's head. The rest of their clothes look fine from behind. */
const BACK_OF_HEAD: Record<AvatarId, { colour: string; below: number }> = {
  'night-owl': { colour: '#2f7f86', below: -14 },
  procrastinator: { colour: HAIR, below: -1 },
  coder: { colour: HAIR, below: -14 },
  artist: { colour: HAIR, below: -5 },
  athlete: { colour: HAIR, below: -1.5 },
  'social-butterfly': { colour: HAIR, below: -14 },
};

const CLOSE_UP = 4;

/** The player's Avatar, seen from behind, and for the goalkeeper with gloves on. Returns the texture's name. */
export function avatarFromBehind(scene: Phaser.Scene, avatar: AvatarId, pose: Pose): string {
  const texture = `ground-${avatar}-${pose}`;
  const step = pose === 'left' || pose === 'right' ? pose : 'standing';
  const front = scene.textures.get(avatarPicture(scene, avatar, { step, size: CLOSE_UP })).getSourceImage() as HTMLCanvasElement;
  const [width, height] = [AVATAR.width * CLOSE_UP, AVATAR.height * CLOSE_UP];
  makeInkPicture(scene, texture, width, height, (ink) => {
    ink.drawImage(front, 0, 0);
    const scale = width / PICTURE.width;
    ink.scale(scale, scale);
    const neck = step === 'standing' ? 37 : 35.5;
    const head = neck - HEAD + 1;
    const { colour, below } = BACK_OF_HEAD[avatar];
    const shade = fade(ink, [14, 0], [42, 10], 'rgba(255,245,210,.2)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.3)');
    inside(ink, () => ink.rect(0, head + below, PICTURE.width, HEAD * 2), () => {
      for (const paint of [colour, shade]) oval(ink, paint, PICTURE.middle, head + 0.5, HEAD - 0.2, HEAD + 0.6);
    });
    if (pose === 'gloves') for (const side of SIDES) paintGlove(ink, PICTURE.middle + side * 12, neck + 22);
    if (pose === 'dive') paintRaisedArms(ink, neck, scale);
  });
  return texture;
}

function paintGlove(ink: Ink, x: number, y: number): void {
  oval(ink, css(COLOURS.yellowEdge), x + 0.6, y + 0.8, 5.6);
  oval(ink, YELLOW, x, y, 5.4);
  line(ink, CREAM, 1.6, [x - 3, y + 1], [x + 3, y + 1]);
}

/** Moves the arms up, in the colour of this Avatar's own sleeves. */
function paintRaisedArms(ink: Ink, neck: number, scale: number): void {
  const [red, green, blue] = ink.getImageData(Math.round(15 * scale), Math.round((neck + 12) * scale), 1, 1).data;
  ink.clearRect(11, neck + 7, 6, 21);
  ink.clearRect(39, neck + 7, 6, 21);
  for (const side of SIDES) {
    line(ink, `rgb(${red},${green},${blue})`, 7, [PICTURE.middle + side * 9, neck + 5], [PICTURE.middle + side * 15, neck - 9], [PICTURE.middle + side * 11, neck - 25]);
    paintGlove(ink, PICTURE.middle + side * 10, neck - 29);
  }
}

// ---- Everyone else ----

interface Look {
  readonly top: string;
  readonly legs: string;
  readonly skin: string;
  readonly hair?: string;
  readonly step?: Step;
  /** Both hands up, to catch or to bowl. */
  readonly armsUp?: boolean;
  readonly cap?: string;
  readonly number?: string;
  readonly hold?: (ink: Ink) => void;
}

function paintPerson(ink: Ink, { top, legs, skin, hair = HAIR, step = 'standing', armsUp = false, cap, number, hold }: Look): void {
  const { middle } = PICTURE;
  const neck = 37;
  const head = neck - HEAD + 1;
  oval(ink, 'rgba(20,48,52,.3)', 31, 71, 17, 5);
  for (const [x, up] of [[-6, step === 'left' ? 5 : 0], [6, step === 'right' ? 5 : 0]] as const) {
    box(ink, legs, middle + x - 5, 54, 10, 14 - up, 3);
    box(ink, CREAM, middle + x - 6, 65 - up, 12, 6, 3);
  }
  for (const side of SIDES) {
    if (armsUp && side === 1) {
      line(ink, top, 7, [middle + 9, neck + 6], [middle + 16, neck - 10]);
      oval(ink, skin, middle + 17, neck - 15, 3.8);
    } else {
      box(ink, top, middle + side * 11 - 4, neck + 4, 8, 12, 4);
      line(ink, skin, 5.5, [middle + side * 11, neck + 14], [middle + side * 11, neck + 23]);
    }
  }
  box(ink, top, middle - 11, neck, 22, 22, 8);
  box(ink, 'rgba(25,30,60,.14)', middle + 3, neck, 8, 22, 6);
  if (number) {
    ink.font = '900 12px Arial';
    ink.textAlign = 'center';
    ink.fillStyle = CREAM;
    ink.fillText(number, middle, neck + 15);
  }
  oval(ink, skin, middle, head, HEAD, HEAD + 0.5);
  inside(ink, () => ink.rect(0, 0, PICTURE.width, head - 3), () => oval(ink, hair, middle, head - 1, HEAD + 1.2, HEAD + 1.6));
  if (cap) {
    inside(ink, () => ink.rect(0, 0, PICTURE.width, head - 4), () => oval(ink, cap, middle, head - 1, HEAD + 1.8, HEAD + 2));
    box(ink, cap, middle - 14, head - 6, 20, 4, 2);
  }
  for (const side of SIDES) oval(ink, HAIR, middle + side * 5, head + 2, 1.9, 2.4);
  line(ink, '#7a3a2a', 1.6, [middle - 2.5, head + 7], [middle, head + 8], [middle + 2.5, head + 7]);
  hold?.(ink);
}

const BLUE = '#2f6f9f';
const RED = '#d6452f';
const WHITE_KIT = { top: '#fdf6e6', legs: '#ece0c6' } as const;

const sign = (ink: Ink) => {
  line(ink, '#8a5a2b', 3, [28, 74], [28, 46]);
  box(ink, css(COLOURS.sign), 3, 40, 50, 21, 4);
  ink.font = '900 11px Arial';
  ink.textAlign = 'center';
  ink.fillStyle = CREAM;
  ink.fillText('JOIN US!', 28, 54.5);
};

const PEOPLE = {
  bowler: { ...WHITE_KIT, skin: '#c98a5e', cap: BLUE },
  'bowler-left': { ...WHITE_KIT, skin: '#c98a5e', cap: BLUE, step: 'left', armsUp: true },
  'bowler-right': { ...WHITE_KIT, skin: '#c98a5e', cap: BLUE, step: 'right', armsUp: true },
  fielder: { ...WHITE_KIT, skin: '#e0a878', cap: BLUE },
  'red-left': { top: RED, legs: '#23323f', skin: '#b87a50', number: '10', step: 'left' },
  'red-right': { top: RED, legs: '#23323f', skin: '#b87a50', number: '10', step: 'right' },
  'blue-left': { top: BLUE, legs: CREAM, skin: '#e0a878', number: '4', step: 'left' },
  'blue-right': { top: BLUE, legs: CREAM, skin: '#e0a878', number: '4', step: 'right' },
  'stall-1': { top: '#7d3f5e', legs: '#3c5a78', skin: '#dca37a', hold: sign },
  'stall-2': { top: '#2f7f86', legs: '#23323f', skin: '#c98a5e', hair: '#4a2a18', hold: sign },
} satisfies Record<string, Look>;

export type Person = keyof typeof PEOPLE;

/** Returns the texture's name. */
export function personPicture(scene: Phaser.Scene, person: Person): string {
  const texture = `ground-${person}`;
  const scale = 2.2;
  makeInkPicture(scene, texture, PICTURE.width * scale, PICTURE.height * scale, (ink) => {
    ink.scale(scale, scale);
    paintPerson(ink, PEOPLE[person]);
  });
  return texture;
}

/** A campus dog, sitting or running, with or without somebody's ball. 64 x 56, with the feet at y 50. */
export function dogPicture(scene: Phaser.Scene, pose: 'sitting' | 'run-1' | 'run-2'): string {
  const texture = `ground-dog-${pose}`;
  const scale = 2.5;
  const [fur, dark, light] = ['#d99a4e', '#a9692c', '#f7dcae'];
  makeInkPicture(scene, texture, 64 * scale, 56 * scale, (ink) => {
    ink.scale(scale, scale);
    oval(ink, 'rgba(20,48,52,.3)', 33, 51, 22, 4);
    if (pose === 'sitting') {
      line(ink, fur, 6, [18, 46], [8, 40], [7, 32]);
      oval(ink, fur, 26, 40, 13, 11);
      oval(ink, fur, 34, 34, 9, 15);
      oval(ink, light, 37, 36, 5, 9);
      for (const x of [31, 39]) box(ink, fur, x - 3, 34, 6, 17, 3);
    } else {
      line(ink, fur, 6, [14, 32], [6, 24]);
      const reach = pose === 'run-1' ? 8 : -2;
      for (const [x, way] of [[17, -1], [23, 1], [38, -1], [44, 1]] as const) line(ink, way < 0 ? dark : fur, 5.5, [x, 38], [x + way * reach, 49]);
      oval(ink, fur, 30, 34, 18, 9.5);
      oval(ink, light, 34, 39, 10, 4);
    }
    const [x, y] = pose === 'sitting' ? [40, 18] : [49, 22];
    oval(ink, fur, x, y, 11, 10);
    oval(ink, light, x + 7, y + 4, 7, 5);
    oval(ink, HAIR, x + 12.5, y + 1.5, 2.4, 2);
    oval(ink, HAIR, x + 3, y - 2, 1.8, 2.3);
    shape(ink, dark, [x - 8, y - 9], [x - 13, y + 5], [x - 5, y + 2], [x - 2, y - 9]);
    box(ink, RED, x - 9, y + 8, 13, 3.5, 2);
    if (pose !== 'sitting') oval(ink, RED, x + 9, y + 8, 4);
    else shape(ink, '#ff7d8c', [x + 5, y + 7], [x + 9, y + 7], [x + 8, y + 13], [x + 6, y + 13]);
  });
  return texture;
}
