// People who stop you in the corridors. Invented characters only. Add your own jokes here.

import type { Floor, Place, Point } from './map';
import type { LookId } from './people';
import type { Stage } from '../../core/mission';

export interface Chatter {
  readonly id: string;
  readonly name: string;
  readonly look: LookId;
  readonly floor: Floor;
  /** They walk between these two spots, or stand still if there is only one. */
  readonly from: Point;
  readonly to?: Point;
  readonly stages: readonly Stage[];
  /** What they say while they waste your time. */
  readonly line: string;
}

export const CHATTERS: readonly Chatter[] = [
  { id: 'gyaan', name: 'Gyaan Senior', look: 'panelist', floor: 0, from: { x: 1130, y: 1380 }, to: { x: 1250, y: 1380 }, stages: [1, 2], line: 'In OUR time, placements came to us. Listen...' },
  { id: 'uncle', name: 'CGPA Uncle', look: 'officer', floor: 0, from: { x: 1390, y: 990 }, stages: [1, 2], line: 'Beta, what is your CGPA? And your cousin\'s?' },
  { id: 'group', name: 'Group Admin', look: 'ready', floor: 1, from: { x: 1130, y: 800 }, to: { x: 1250, y: 800 }, stages: [1, 2], line: 'Did you read my 43 messages? I will read them.' },
  { id: 'photo', name: 'Photo Critic', look: 'staffBlue', floor: 1, from: { x: 1250, y: 560 }, stages: [1], line: 'Is that your ID photo face? Practise it once.' },
  { id: 'notes', name: 'Notes Dealer', look: 'chaiwala', floor: 0, from: { x: 1230, y: 600 }, to: { x: 1230, y: 700 }, stages: [2], line: 'HR questions, leaked, 2009 edition. Only 50!' },
  { id: 'selfie', name: 'Selfie Didi', look: 'staffPink', floor: 0, from: { x: 1190, y: 455 }, stages: [3], line: 'One selfie before you are rich! One more...' },
];

/** Walk in here and they start talking. It is a circle on the floor, so it looks flatter than it is wide. */
export const CIRCLE = { across: 60, down: 42 } as const;
const WALK_MS = 5200;

/** Where they are, at a time of the day. */
export function chatterAt({ from, to = from }: Chatter, clockMs: number): Point {
  const part = (1 - Math.cos((clockMs / WALK_MS) * Math.PI)) / 2;
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}

/** `size` 1 is the circle itself. */
export function isInCircle(chatter: Chatter, clockMs: number, { floor, x, y }: Place, size = 1): boolean {
  const at = chatterAt(chatter, clockMs);
  return floor === chatter.floor && Math.hypot((x - at.x) / CIRCLE.across, (y - at.y) / CIRCLE.down) < size;
}
