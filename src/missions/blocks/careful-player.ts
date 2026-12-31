// A computer player that sneaks like a careful person would. Only the tests use it, to prove every stage can be won.

import { bannersUp, currentGoal, duck, hideOrLeave, patienceOf, roomNearby, tick, STAGES, type Escape, type Guard, type Push } from './logic';
import { isInTheWay, isNearGhost } from './hurdles';
import { HIDING_ROOMS, canSee, distance, inFrontOf, nextSpot, roomNamed, wayTo, type Point } from './map';

const STEP_MS = 50;

export interface Choice {
  readonly push: Push;
  /** Whether to hide, or come out. */
  readonly press: boolean;
  readonly duck?: boolean;
}
const WAIT: Choice = { push: { x: 0, y: 0 }, press: false };
const PRESS: Choice = { push: { x: 0, y: 0 }, press: true };
/** How far ahead this player looks for things to duck under. */
const AHEAD = { banner: 22, ghost: 42 } as const;

/** Plays one step. */
export function playCarefully(escape: Escape): Escape {
  const choice = decide(escape);
  const ready = choice.press ? hideOrLeave(escape) : choice.duck ? duck(escape) : escape;
  return tick(ready, STEP_MS, choice.push);
}

export function decide(escape: Escape): Choice {
  const choice = walkOrHide(escape);
  return choice.press ? choice : { ...choice, duck: shouldDuck(escape, choice.push) };
}

function shouldDuck({ duckMs, hidingIn, ghosts, player, ...escape }: Escape, { x, y }: Push): boolean {
  if (duckMs > 0 || hidingIn) return false;
  const ahead = { x: player.x + x * AHEAD.banner, y: player.y + y * AHEAD.banner };
  const banners = bannersUp({ ...escape, duckMs, ghosts, player });
  return banners.some((banner) => isInTheWay(banner, player, ahead)) || ghosts.some((ghost) => isNearGhost(ghost, player, AHEAD.ghost));
}

function walkOrHide(escape: Escape): Choice {
  const { phase, hidingIn, player } = escape;
  if (phase !== 'sneaking') return WAIT;
  if (hidingIn) return isSafeToLeave(escape, hidingIn) ? PRESS : WAIT;

  const { floor } = STAGES[escape.stage];
  const goal = currentGoal(escape);
  const nearby = roomNearby(escape);
  if (escape.guards.some((guard) => isThreat(escape, guard))) {
    if (nearby) return PRESS;
    const shelter = nearestShelter(escape);
    if (shelter) return { push: towards(player, shelter), press: false };
  } else if (goal.kind === 'key' && nearby?.id === goal.room) {
    return PRESS;
  }
  // Never walk into the back of a guard.
  const spot = nextSpot(wayTo(floor, inFrontOf(roomNamed(goal.room))), player, 3);
  const isBlocked = escape.guards.some((guard) => distance(guard, player) < 60 && distance(guard, spot) < distance(guard, player));
  return isBlocked ? WAIT : { push: towards(player, spot), press: false };
}

function isThreat({ player, stage, graceMs }: Escape, guard: Guard): boolean {
  if (graceMs > 1800 || guard.mode === 'leave') return false;
  const far = distance(guard, player);
  if (guard.mode === 'stuck') return false;
  if (guard.mode === 'alert' || guard.mode === 'chase' || guard.mode === 'investigate') return far < 220;
  return far < 165 && isFacing(guard, player) && canSee(STAGES[stage].floor, guard, player);
}

function isSafeToLeave(escape: Escape, room: string): boolean {
  if (patienceOf(escape, room) < 200) return true;
  return !escape.guards.some((guard) => {
    const far = distance(guard, escape.player);
    return far < 45 || (far < 190 && (guard.mode !== 'patrol' || isFacing(guard, escape.player)));
  });
}

function isFacing(guard: Guard, { x, y }: Point): boolean {
  const right = x - guard.x;
  const down = y - guard.y;
  return right * Math.cos(guard.facing) + down * Math.sin(guard.facing) > 0.4 * Math.hypot(right, down);
}

function nearestShelter(escape: Escape): Point | undefined {
  const { player, stage, guards } = escape;
  return HIDING_ROOMS.filter((room) => patienceOf(escape, room.id) > 1500)
    .map(inFrontOf)
    .filter((front) => distance(front, player) < 170 && canSee(STAGES[stage].floor, player, front))
    .filter((front) => guards.every((guard) => distance(guard, front) > distance(player, front) * 0.8))
    .sort((a, b) => distance(a, player) - distance(b, player))[0];
}

function towards(from: Point, to: Point): Push {
  const far = distance(from, to);
  return far < 1 ? { x: 0, y: 0 } : { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
}
