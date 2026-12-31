// Spots in the corridors that patrols, banners and ghosts use. No Phaser here.

import type { Point } from './map';

type Block = '4' | '5';
/** In Block 4. Block 5 has the same ones, seen in a mirror. */
const PLACES = {
  corner: { x: 287, y: 255 },
  west: { x: 288, y: 400 },
  besideShaft: { x: 287, y: 300 },
  leftWingMiddle: { x: 360, y: 612 },
  rightWingBottom: { x: 650, y: 671 },
  rightWingMiddle: { x: 763, y: 561 },
  rightWingUpper: { x: 770, y: 553 },
  rightWingTop: { x: 838, y: 487 },
  courtyardTop: { x: 543, y: 400 },
  courtyardBottom: { x: 543, y: 560 },
} as const;

export const at = (block: Block, place: keyof typeof PLACES): Point => {
  const { x, y } = PLACES[place];
  return block === '4' ? { x, y } : { x: 2004 - x, y: y - 15 };
};
export const in8A = { west: { x: 800, y: 350 }, middle: { x: 871, y: 350 }, east: { x: 1200, y: 350 } } as const;
