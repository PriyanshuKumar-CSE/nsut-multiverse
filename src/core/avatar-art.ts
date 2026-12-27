import type Phaser from 'phaser';
import { makePicture } from './picture';
import type { AvatarId } from './player';

// Plain shapes until the shared art pack is chosen.

type Art = Phaser.GameObjects.Graphics;

/** The player's position is their feet, 34 pixels down this 32 x 44 picture. */
export const AVATAR_ORIGIN = { x: 0.5, y: 34 / 44 } as const;

/** Makes the Avatar's picture if needed, and returns its texture name. */
export function avatarPicture(scene: Phaser.Scene, avatar: AvatarId): string {
  const texture = `avatar:${avatar}`;
  makePicture(scene, texture, 32, 44, PAINT[avatar]);
  return texture;
}

const SKIN = 0xf2b98a;
const HAIR = 0x2b1a10;

function paintBody(art: Art, shirt: number, trousers = 0x26324f): void {
  art.fillStyle(0x000000, 0.3).fillEllipse(16, 41, 24, 6);
  art.fillStyle(trousers).fillRect(9, 32, 6, 10).fillRect(17, 32, 6, 10);
  art.fillStyle(shirt).fillRect(6, 18, 20, 16);
  art.fillStyle(SKIN).fillRect(8, 4, 16, 15);
}

function paintEyes(art: Art): void {
  art.fillStyle(HAIR).fillRect(12, 11, 3, 3).fillRect(19, 11, 3, 3);
}

const PAINT: Record<AvatarId, (art: Art) => void> = {
  // Hood up, eyes wide open.
  'night-owl': (art) => {
    paintBody(art, 0x4b3fb0);
    art.fillStyle(0x4b3fb0).fillRect(6, 1, 20, 6).fillRect(6, 4, 3, 15).fillRect(23, 4, 3, 15);
    art.fillStyle(0xffd84d).fillCircle(13, 12, 3.5).fillCircle(20, 12, 3.5);
    paintEyes(art);
  },
  // Pyjamas, messy hair, sleeping mask pushed up.
  procrastinator: (art) => {
    paintBody(art, 0x9fd3ff, 0x9fd3ff);
    art.fillStyle(0xffffff).fillRect(10, 18, 2, 16).fillRect(16, 18, 2, 16).fillRect(22, 18, 2, 16);
    art.fillStyle(HAIR).fillRect(7, 2, 18, 5).fillRect(5, 0, 5, 4).fillRect(14, 0, 4, 3).fillRect(23, 0, 5, 5);
    art.fillStyle(0xff8ad1).fillRect(7, 6, 18, 4);
    art.fillStyle(HAIR).fillRect(11, 13, 4, 1).fillRect(18, 13, 4, 1);
  },
  // Headphones and glasses.
  coder: (art) => {
    paintBody(art, 0x24272e);
    art.fillStyle(0x7df9c9).fillRect(11, 23, 3, 6).fillRect(18, 23, 3, 6);
    art.fillStyle(HAIR).fillRect(7, 2, 18, 5);
    art.fillStyle(0x7df9c9).fillRect(6, 0, 20, 2).fillRect(4, 7, 4, 8).fillRect(24, 7, 4, 8);
    paintEyes(art);
    art.lineStyle(1, 0x000000).strokeRect(10.5, 9.5, 5, 6).strokeRect(17.5, 9.5, 5, 6);
  },
  // Beret and a painted apron.
  artist: (art) => {
    paintBody(art, 0xf4efe4);
    art.fillStyle(0xff5a7a).fillRect(9, 22, 4, 4);
    art.fillStyle(0x5ac8ff).fillRect(18, 20, 4, 4);
    art.fillStyle(0xffd84d).fillRect(14, 28, 4, 4);
    art.fillStyle(HAIR).fillRect(7, 5, 3, 12).fillRect(22, 5, 3, 12);
    art.fillStyle(0xd93a4f).fillEllipse(14, 4, 24, 8).fillRect(12, 0, 3, 2);
    paintEyes(art);
  },
  // Headband, numbered jersey and shorts.
  athlete: (art) => {
    paintBody(art, 0xff8a2b, SKIN);
    art.fillStyle(0x1d1238).fillRect(8, 32, 16, 4);
    art.fillStyle(0xffffff).fillRect(15, 21, 3, 10).fillRect(13, 22, 2, 2);
    art.fillStyle(HAIR).fillRect(7, 1, 18, 5);
    art.fillStyle(0xffffff).fillRect(7, 6, 18, 3);
    paintEyes(art);
  },
  // Butterfly wings and sunglasses.
  'social-butterfly': (art) => {
    art.fillStyle(0xd58aff).fillEllipse(5, 20, 10, 13).fillEllipse(27, 20, 10, 13);
    art.fillStyle(0xffd84d).fillEllipse(6, 30, 8, 8).fillEllipse(26, 30, 8, 8);
    paintBody(art, 0xff4fa3);
    art.fillStyle(HAIR).fillRect(7, 1, 18, 6).fillRect(6, 4, 3, 14).fillRect(23, 4, 3, 14);
    art.fillStyle(0x000000).fillRect(10, 10, 6, 5).fillRect(17, 10, 6, 5).fillRect(15, 11, 3, 1);
  },
};
