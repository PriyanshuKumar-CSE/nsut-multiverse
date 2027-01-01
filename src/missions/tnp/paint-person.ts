import { AVATAR, AVATAR_ORIGIN } from '../../core/avatar-art';
import { box, fade, inside, line, oval, shape } from '../../core/ink';
import { makeInkPicture, type Ink } from '../../core/picture';
import { LOOKS, type Look, type LookId, type Pose } from './people';

// People are drawn like the Avatars: 56 x 78, with the feet at y 70.
const DRAWING = { width: 56, height: 78 } as const;
const MIDDLE = 28;
const HAIR = '#2b1a14';
const WHITE = '#fdfdf8';
const SIDES = [-1, 1] as const;

/** Makes the picture if needed, and returns its texture name. It is as big as an Avatar. */
export function personPicture(scene: Phaser.Scene, id: LookId, pose: Pose = 'front'): string {
  const texture = `tnp-person-${id}-${pose}`;
  makeInkPicture(scene, texture, AVATAR.width, AVATAR.height, (ink) => {
    ink.scale(AVATAR.width / DRAWING.width, AVATAR.height / DRAWING.height);
    paintPerson(ink, LOOKS[id], pose);
  });
  return texture;
}

export const addPerson = (scene: Phaser.Scene, x: number, y: number, id: LookId, pose?: Pose): Phaser.GameObjects.Image =>
  scene.add.image(x, y, personPicture(scene, id, pose)).setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y);

function paintPerson(ink: Ink, look: Look, pose: Pose): void {
  const { top, legs = '#35424c', skin, tie, isSuit, dupatta, folder } = look;
  const isSitting = pose === 'sitting';
  const neck = isSitting ? 34 : 37;
  const hips = neck + 19;
  oval(ink, 'rgba(30,25,45,.26)', MIDDLE + 3, 70, 17, 5);

  if (look.hair === 'long') box(ink, look.hairColour ?? HAIR, MIDDLE - 14, neck - 21, 28, 27, 11);

  // Legs, in trousers with one good crease.
  for (const side of SIDES) {
    if (isSitting) {
      box(ink, legs, MIDDLE + side * 6 - 5, hips - 3, 10, 9, 4);
      box(ink, fade(ink, [0, hips], [0, 70], legs, '#1a242c'), MIDDLE + side * 6 - 4, hips + 3, 8, 69 - hips, 2);
    } else {
      box(ink, legs, MIDDLE + side * 5 - 4, hips - 2, 8, 70 - hips, 2);
    }
    oval(ink, '#1c1512', MIDDLE + side * 6, 69.5, 5.5, 3);
  }

  // Arms, then the body.
  for (const side of SIDES) {
    line(ink, top, 7, [MIDDLE + side * 11, neck + 4], [MIDDLE + side * 14, neck + 15]);
    oval(ink, skin, MIDDLE + side * 14, neck + 18, 3.4);
  }
  const body = () => ink.roundRect(MIDDLE - 12.5, neck - 1, 25, 21, [8, 8, 4, 4]);
  inside(ink, body, () => {
    box(ink, top, 0, 0, DRAWING.width, DRAWING.height);
    if (pose !== 'back') {
      if (isSuit) shape(ink, WHITE, [MIDDLE - 5, neck - 2], [MIDDLE + 5, neck - 2], [MIDDLE, neck + 13]);
      else for (const side of SIDES) shape(ink, 'rgba(255,255,255,.55)', [MIDDLE, neck], [MIDDLE + side * 7, neck - 1], [MIDDLE + side * 4, neck + 5]);
      if (tie) shape(ink, tie, [MIDDLE - 2, neck], [MIDDLE + 2, neck], [MIDDLE + 3.2, neck + 13], [MIDDLE, neck + 16], [MIDDLE - 3.2, neck + 13]);
      if (dupatta) line(ink, dupatta, 5, [MIDDLE - 9, neck - 1], [MIDDLE - 2, neck + 8], [MIDDLE + 9, neck + 20]);
    }
    box(ink, fade(ink, [15, 0], [42, 0], 'rgba(255,245,210,.2)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.26)'), 0, 0, DRAWING.width, DRAWING.height);
  });
  if (folder && pose !== 'back') {
    box(ink, folder, MIDDLE + 3, neck + 8, 15, 12, 1.5);
    box(ink, WHITE, MIDDLE + 5, neck + 6.5, 11, 3);
  }
  paintHead(ink, look, neck - 11.5, pose === 'back');
  if (look.hair === 'long' && pose === 'back') box(ink, look.hairColour ?? HAIR, MIDDLE - 12, neck - 16, 24, 26, 9);
}

function paintHead(ink: Ink, { skin, hair, hairColour, glasses }: Look, y: number, isBack: boolean): void {
  const colour = hairColour ?? (hair === 'grey' ? '#b9b4ae' : HAIR);
  const size = 12.5;
  if (hair === 'bun') oval(ink, colour, MIDDLE, y - 14, 6.5);
  for (const side of SIDES) oval(ink, skin, MIDDLE + side * 12, y + 2, 2.6, 3.2);
  oval(ink, skin, MIDDLE, y, size, size + 0.5);
  inside(ink, () => ink.ellipse(MIDDLE, y, size + 0.6, size + 1, 0, 0, Math.PI * 2), () => {
    if (hair === 'bald') for (const side of SIDES) box(ink, '#4a3a33', MIDDLE + side * 11 - 3, y - 4, 6, isBack ? 11 : 8, 2);
    else if (isBack) box(ink, colour, 0, y - 20, DRAWING.width, 27);
    else {
      box(ink, colour, 0, y - 20, DRAWING.width, 13);
      for (const side of SIDES) box(ink, colour, MIDDLE + side * 12 - 3, y - 8, 6, hair === 'long' || hair === 'bun' ? 12 : 6, 2);
    }
  });
  if (hair === 'spiky') shape(ink, colour, [MIDDLE - 13, y - 5], [MIDDLE - 12, y - 16], [MIDDLE - 6, y - 12], [MIDDLE - 2, y - 19], [MIDDLE + 3, y - 12], [MIDDLE + 9, y - 17], [MIDDLE + 13, y - 5]);
  if (!isBack) {
    for (const side of SIDES) {
      oval(ink, '#241611', MIDDLE + side * 4.6, y + 1.5, 1.7, 2.1);
      if (glasses) {
        ink.strokeStyle = glasses;
        ink.lineWidth = 1.5;
        ink.beginPath();
        ink.roundRect(MIDDLE + side * 4.8 - 4, y - 2, 8, 7, 2.5);
        ink.stroke();
      }
    }
    line(ink, '#8a4a35', 1.5, [MIDDLE - 2.5, y + 7.5], [MIDDLE + 0.5, y + 8.2], [MIDDLE + 3, y + 7]);
  }
  oval(ink, fade(ink, [14, y - 12], [42, y + 12], 'rgba(255,245,210,.18)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.2)'), MIDDLE, y, size, size);
}
