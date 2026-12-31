import type Phaser from 'phaser';
import { AVATAR, avatarPicture, type Step } from './avatar-art';
import { fade, inside, oval } from './ink';
import { makeInkPicture, type Ink } from './picture';
import type { AvatarId } from './player';

// Avatars seen from behind, for Missions where the player looks over their shoulder.

/** The Avatars are drawn at this size, whatever their picture's size is. */
const DRAWING = { width: 56, middle: 28, head: 12.5 } as const;
const HAIR = '#2b1a14';

/** What covers the back of each Avatar's head. The rest of their clothes look fine from behind. */
const BACK_OF_HEAD: Record<AvatarId, { colour: string; below: number }> = {
  'night-owl': { colour: '#2f7f86', below: -14 },
  procrastinator: { colour: HAIR, below: -1 },
  coder: { colour: HAIR, below: -14 },
  artist: { colour: HAIR, below: -5 },
  athlete: { colour: HAIR, below: -1.5 },
  'social-butterfly': { colour: HAIR, below: -14 },
};

interface BackLook {
  step?: Step;
  size: number;
  /** Something more to paint on top. `neck` is its y in the drawing, and `scale` is pixels for each step in it. */
  extra?: { name: string; paint: (ink: Ink, neck: number, scale: number) => void };
}

/** Makes the picture if needed, and returns its texture name. It is as big as `avatarPicture` of the same size. */
export function avatarBack(scene: Phaser.Scene, avatar: AvatarId, { step = 'standing', size, extra }: BackLook): string {
  const texture = `avatar-back:${avatar}:${extra?.name ?? step}:${size}`;
  const front = scene.textures.get(avatarPicture(scene, avatar, { step, size })).getSourceImage() as HTMLCanvasElement;
  const [width, height] = [AVATAR.width * size, AVATAR.height * size];
  makeInkPicture(scene, texture, width, height, (ink) => {
    ink.drawImage(front, 0, 0);
    const scale = width / DRAWING.width;
    ink.scale(scale, scale);
    const neck = step === 'standing' ? 37 : 35.5;
    const head = neck - DRAWING.head + 1;
    const { colour, below } = BACK_OF_HEAD[avatar];
    const shade = fade(ink, [14, 0], [42, 10], 'rgba(255,245,210,.2)', 'rgba(255,245,210,0)', 'rgba(25,30,60,.3)');
    inside(ink, () => ink.rect(0, head + below, DRAWING.width, DRAWING.head * 2), () => {
      for (const paint of [colour, shade]) oval(ink, paint, DRAWING.middle, head + 0.5, DRAWING.head - 0.2, DRAWING.head + 0.6);
    });
    extra?.paint(ink, neck, scale);
  });
  return texture;
}
