// Things to duck under: fest banners, which hang still, and ghosts, which don't. No Phaser here.

import { distance, seeUntil, type Floor, type Point } from './map';
import { at, in8A } from './places';

/** A banner across a corridor, from its left end to its right end. */
export interface Banner {
  readonly id: string;
  readonly from: Point;
  readonly to: Point;
  readonly words: string;
}

/** Hangs a banner from wall to wall. `turn` is its slope, in radians. */
function hang(floor: Floor, id: string, middle: Point, turn: number, words: string): Banner {
  const endAt = (angle: number): Point => {
    const far = seeUntil(floor, middle, angle, 45);
    return { x: middle.x + Math.cos(angle) * far, y: middle.y + Math.sin(angle) * far };
  };
  return { id, from: endAt(turn + Math.PI), to: endAt(turn), words };
}

/** On the first floor. Invented fests only. */
export const FEST_BANNERS: readonly Banner[] = [
  hang(1, 'welcome', at('5', 'besideShaft'), 0, 'FEST!'),
  hang(1, 'dj', at('5', 'leftWingMiddle'), Math.PI / 4, 'DJ NIGHT'),
  hang(1, 'food', at('5', 'rightWingUpper'), -Math.PI / 4, 'FREE FOOD*'),
  hang(1, 'sponsor', in8A.middle, Math.PI / 4, 'SPONSOR US'),
  hang(1, 'battle', at('4', 'rightWingUpper'), Math.PI / 4, 'ROCK SHOW'),
];

/** Whether someone going from `a` to `b` meets this banner. */
export function isInTheWay({ from, to }: Banner, a: Point, b: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(from, to, a) > 0 !== side(from, to, b) > 0 && side(a, b, from) > 0 !== side(a, b, to) > 0;
}

/** Seniors who are still waiting for 75%. Walls don't stop them. */
export interface Ghost extends Point {
  readonly id: number;
  readonly route: readonly [Point, Point];
  /** Which end of the route it is drifting to. */
  readonly end: 0 | 1;
  /** Until it comes back, after scaring someone. */
  readonly awayMs: number;
  /** True while it floats over someone who has ducked, so that one duck counts once. */
  readonly isOverhead: boolean;
}

export const GHOST_ROUTES: readonly (readonly [Point, Point])[] = [
  [at('4', 'rightWingTop'), at('4', 'rightWingBottom')],
  [in8A.east, in8A.west],
  [at('5', 'rightWingMiddle'), { x: 1120, y: 430 }],
];
const GHOST_SPEED = 36;
const AWAY_MS = 7000;
/** A ghost this close scares whoever is standing. */
export const GHOST_REACH = 13;
/** A ghost never comes back closer to the player than this. */
const COMES_BACK = 150;

export const newGhost = (route: readonly [Point, Point], id: number): Ghost => ({
  id, route, ...route[0], end: 1, awayMs: 0, isOverhead: false,
});
export const vanish = (ghost: Ghost): Ghost => ({ ...ghost, awayMs: AWAY_MS, isOverhead: false });

export function drift(ghost: Ghost, player: Point, ms: number): Ghost {
  const { route, end, awayMs } = ghost;
  if (awayMs > ms) return { ...ghost, awayMs: awayMs - ms };
  if (awayMs > 0) {
    // Back at whichever end is farther from the player.
    const start = distance(route[0], player) > distance(route[1], player) ? 0 : 1;
    if (distance(route[start], player) < COMES_BACK) return ghost;
    return { ...ghost, ...route[start], end: start === 0 ? 1 : 0, awayMs: 0 };
  }
  const goal = route[end];
  const far = distance(ghost, goal);
  if (far < 2) return { ...ghost, end: end === 0 ? 1 : 0 };
  const part = Math.min(1, (GHOST_SPEED * ms) / 1000 / far);
  return { ...ghost, x: ghost.x + (goal.x - ghost.x) * part, y: ghost.y + (goal.y - ghost.y) * part };
}

export const isNearGhost = (ghost: Ghost, spot: Point, reach: number = GHOST_REACH): boolean =>
  ghost.awayMs === 0 && distance(ghost, spot) < reach;
