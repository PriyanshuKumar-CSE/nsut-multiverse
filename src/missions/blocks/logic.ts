// The rules of the Mission. No Phaser here, so they can be tested without opening the game.
// Distances are in the units of the floor plan. Times are in milliseconds.

import type { Stage } from '../../core/mission';
import {
  FEST_BANNERS, GHOST_ROUTES, drift, isInTheWay, isNearGhost, newGhost, vanish, type Banner, type Ghost,
} from './hurdles';
import { BANNER_LINES, BOO_LINES, CAUGHT_LINES, GHOST_CLASS_LINES, KNOCK_LINES, TEACHER_LINES } from './lines';
import {
  HIDING_ROOMS,
  canSee,
  distance,
  fits,
  inFrontOf,
  nextSpot,
  roomNamed,
  wayTo,
  type Floor,
  type HidingRoom,
  type Point,
  type Way,
} from './map';
import { at, in8A } from './places';

export const FULL_HEARTS = 3;

export const INTRO_MS = 4000;
/** The card stays at least this long, so that a key still held down doesn't skip it. */
const SHORTEST_INTRO_MS = 900;
const CAUGHT_MS = 2000;
export const ROOF_MS = 5500;
/** Every win lasts between these. The gates see to the first, and the bell on the last floor to the second. */
const SHORTEST_WIN_MS = 100_000;
export const LONGEST_WIN_MS = 150_000;
/** The screen freezes for a moment at each scare, and the rules don't see that. */
const FREEZES_MS = 1500;

/** After being caught, nobody notices the player for this long. */
const GRACE_MS = 3000;

/** Units each second. */
const PLAYER_SPEED = 110;
const PATROL_SPEED = 58;
const CHASE_SPEED = 116;
const AMBUSH_SPEED = 130;
export const PLAYER_RADIUS = 5;

/** What a guard can see: this far, and this much to each side. */
export const SIGHT = { far: 115, side: 0.5 } as const;
/** A guard this close catches the player. */
const REACH = 13;
/** A guard who sees the player is surprised for a moment first. */
const ALERT_MS = 500;
const SEARCH_MS = 1300;
/** Guards look around at each end of their patrol. */
const PAUSE_MS = 900;
const TURN_SPEED = 5;

/** How close the player must be to a door to hide behind it. */
const DOOR_REACH = 24;
/** How long a teacher puts up with the player. It comes back slowly once the player has left, unless they were thrown out. */
export const PATIENCE_MS = 8500;
const FORGIVING = 0.35;

/** An ambusher starts this far behind, shouts, and then runs. */
const AMBUSH = { behind: 105, warningMs: 800, runMs: 6000, searchMs: 1100, leaveMs: 1000, doorWithin: 85, patienceMs: 7000, trail: 160 } as const;
const TRAIL_STEP = 6;
/** Long steps are cut into pieces, so that nobody jumps through a wall if the game freezes. */
const LONGEST_STEP = 50;

/** How long one press keeps the player down, and how much slower that is. */
export const DUCK_MS = 900;
const DUCK_SLOWDOWN = 0.75;
/** Tangled in a banner, or scared stiff by a ghost. */
export const STUCK_MS = { player: 1000, guard: 2400 } as const;
/** Guards this close hear a tangle or a scream, and come to look. */
const NOISE_REACH = 230;
const LISTEN_MS = 500;
const LOOK_SPEED = 84;

export type Goal =
  | { readonly kind: 'stairs'; readonly room: string }
  /** The roof is locked, so the last stage has a key to fetch first. */
  | { readonly kind: 'key'; readonly room: string };

/** Change these to make a stage easier or harder. */
export const STAGES: Record<Stage, {
  readonly floor: Floor;
  readonly start: Point;
  readonly goals: readonly Goal[];
  /** The bell rings after this, and the player loses. It can ring sooner on the last floor, if the others took long. */
  readonly limitMs: number;
  /** The gate at the stairs opens this long after the whole Escape began, so only those who rush have to wait. */
  readonly gateOpensAtMs: number;
  /** Each guard walks to the end of their list and back. */
  readonly patrols: readonly (readonly Point[])[];
  /** A guard jumps out after the player has walked about this far. */
  readonly ambushes: readonly number[];
  readonly banners?: readonly Banner[];
  readonly ghosts?: typeof GHOST_ROUTES;
}> = {
  1: {
    floor: 0,
    start: { x: 543, y: 785 },
    goals: [{ kind: 'stairs', room: '5-STAIRS-NW' }],
    limitMs: 45_000,
    gateOpensAtMs: 24_000,
    patrols: [
      [at('4', 'courtyardTop'), at('4', 'courtyardBottom')],
      [in8A.west, in8A.east],
      [at('5', 'west'), at('5', 'corner')],
    ],
    ambushes: [560],
  },
  2: {
    floor: 1,
    start: inFrontOf(roomNamed('5-STAIRS-NW')),
    goals: [{ kind: 'stairs', room: '4-STAIRS-SE' }],
    limitMs: 60_000,
    gateOpensAtMs: 60_000,
    patrols: [
      [at('5', 'rightWingBottom'), at('5', 'rightWingTop')],
      [in8A.west, in8A.east],
      [at('4', 'rightWingBottom'), at('4', 'rightWingTop')],
    ],
    ambushes: [450, 1250],
    banners: FEST_BANNERS,
  },
  3: {
    floor: 2,
    start: inFrontOf(roomNamed('4-STAIRS-SE')),
    goals: [{ kind: 'key', room: '5-LAB-E' }, { kind: 'stairs', room: '8A-STAIRS-UP-E' }],
    limitMs: 70_000,
    gateOpensAtMs: SHORTEST_WIN_MS - ROOF_MS,
    patrols: [
      [in8A.west, in8A.east],
      [at('5', 'rightWingBottom'), at('5', 'rightWingMiddle')],
    ],
    ambushes: [230, 1050],
    ghosts: GHOST_ROUTES,
  },
};

/** In Demo Mode the last floor is over in about 30 seconds. It starts at the locked roof stairs, beside Block 5. */
export const DEMO = {
  start: { x: 1000, y: 470 },
  limitMs: 45_000,
  patrols: [[at('5', 'rightWingBottom'), at('5', 'rightWingMiddle')]],
  ambushes: [230],
} as const;

const planOf = ({ stage, oneStageOnly }: Pick<Escape, 'stage' | 'oneStageOnly'>) =>
  oneStageOnly && stage === 3 ? { ...STAGES[stage], ...DEMO } : STAGES[stage];

export interface Guard {
  readonly id: number;
  readonly kind: 'patrol' | 'ambush';
  readonly x: number;
  readonly y: number;
  /** Where they are looking, in radians. */
  readonly facing: number;
  readonly mode: 'patrol' | 'pause' | 'alert' | 'chase' | 'investigate' | 'stuck' | 'search' | 'return' | 'leave';
  /** Milliseconds since this mode began. */
  readonly modeMs: number;
  /** The spot in their patrol they are walking to, and whether they are on the way out or back. */
  readonly leg: number;
  readonly direction: 1 | -1;
  /** Where they last saw or heard the player. */
  readonly target: Point;
  /** The way to a noise. */
  readonly way?: Way;
}

/** One attempt at the Mission. Nothing here is changed: each rule returns a new Escape. */
export interface Escape {
  readonly oneStageOnly: boolean;
  readonly status: 'playing' | 'won' | 'lost';
  readonly stage: Stage;
  readonly stagesPassed: number;
  readonly phase: 'intro' | 'sneaking' | 'caught' | 'roof';
  /** Milliseconds since this phase began. */
  readonly phaseMs: number;
  /** Milliseconds since the whole Escape began, with the cards. */
  readonly totalMs: number;
  /** Until the bell. */
  readonly msLeft: number;
  /** Carries through all three stages. */
  readonly hearts: number;
  /** Where the player's feet are. */
  readonly player: Point;
  /** Where the player has been, oldest first. Ambushers start here, so they always come from behind. */
  readonly trail: readonly Point[];
  readonly walked: number;
  /** The room the player is hiding in, if any. */
  readonly hidingIn?: string;
  /** How long each teacher will still put up with the player. Rooms not used yet are left out. */
  readonly patience: Readonly<Record<string, number>>;
  readonly graceMs: number;
  /** How much longer the player stays down. */
  readonly duckMs: number;
  /** How much longer the player can't move. */
  readonly stuckMs: number;
  /** Things ducked under in this stage. */
  readonly ducked: number;
  /** Banners that someone has run into. */
  readonly bannersDown: readonly string[];
  readonly ghosts: readonly Ghost[];
  readonly goalIndex: number;
  readonly guards: readonly Guard[];
  /** How far the player must walk before each ambush in this stage. */
  readonly ambushesLeft: readonly number[];
  readonly nextGuardId: number;
  /** What happened last, such as being thrown out of a class. */
  readonly news?: { readonly line: string; readonly number: number };
  readonly random: Random;
}

type Random = () => number;
/** The way the player is pushing, from no movement (0) to full speed (1). */
export interface Push {
  readonly x: number;
  readonly y: number;
}

export function newEscape(stage: Stage, oneStageOnly: boolean, random: Random): Escape {
  return startStage(
    {
      oneStageOnly,
      status: 'playing',
      stagesPassed: 0,
      hearts: FULL_HEARTS,
      totalMs: 0,
      nextGuardId: 0,
      random,
    },
    stage,
  );
}

type BetweenStages = Pick<Escape, 'oneStageOnly' | 'status' | 'stagesPassed' | 'hearts' | 'totalMs' | 'nextGuardId' | 'random'>;

function startStage(between: BetweenStages, stage: Stage): Escape {
  const { start, limitMs, patrols, ambushes } = planOf({ ...between, stage });
  const { random } = between;
  return {
    ...between,
    stage,
    phase: 'intro',
    phaseMs: 0,
    msLeft: stage === 3 ? Math.min(limitMs, timeForLastFloor(between)) : limitMs,
    player: start,
    trail: [start],
    walked: 0,
    patience: {},
    graceMs: 0,
    duckMs: 0,
    stuckMs: 0,
    ducked: 0,
    bannersDown: [],
    ghosts: (STAGES[stage].ghosts ?? []).map(newGhost),
    goalIndex: 0,
    guards: patrols.map((route, index) => newPatrol(route, between.nextGuardId + index, start, random)),
    ambushesLeft: ambushes.map((far) => far + random() * 120),
    nextGuardId: between.nextGuardId + patrols.length,
  };
}

/** What is left of the longest win, after the card, the roof, and every capture that the player could still come back from. */
const timeForLastFloor = ({ totalMs, hearts }: BetweenStages): number =>
  LONGEST_WIN_MS - totalMs - FREEZES_MS - INTRO_MS - ROOF_MS - CAUGHT_MS * (hearts - 1);

/** Starts somewhere along the first part of the route, so that no two attempts are the same, but never near the player. */
function newPatrol(route: readonly Point[], id: number, player: Point, random: Random): Guard {
  const [from, to] = route as [Point, Point];
  const part = random() * 0.8;
  const spot = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
  return {
    id,
    kind: 'patrol',
    ...(distance(spot, player) > SIGHT.far * 1.3 ? spot : from),
    facing: angleTo(from, to),
    mode: 'patrol',
    modeMs: 0,
    leg: 1,
    direction: 1,
    target: to,
  };
}

const floorOf = ({ stage }: Escape): Floor => STAGES[stage].floor;

/** Where the player should go next. */
export function currentGoal({ stage, goalIndex }: Escape): Goal {
  const { goals } = STAGES[stage];
  return goals[Math.min(goalIndex, goals.length - 1)]!;
}

// ---- Time ----

/** Lets time pass while the player pushes in a direction. */
export function tick(escape: Escape, ms: number, push: Push = { x: 0, y: 0 }): Escape {
  let now = escape;
  for (let left = ms; left > 0; left -= LONGEST_STEP) now = step(now, Math.min(left, LONGEST_STEP), push);
  return now;
}

function step(escape: Escape, ms: number, push: Push): Escape {
  if (escape.status !== 'playing') return escape;
  const after = { ...escape, phaseMs: escape.phaseMs + ms, totalMs: escape.totalMs + ms };
  if (escape.phase === 'intro') return after.phaseMs < INTRO_MS ? after : startPhase(after, 'sneaking');
  if (escape.phase === 'roof') return after.phaseMs < ROOF_MS ? after : { ...after, status: 'won' };
  if (escape.phase === 'caught') return after.phaseMs < CAUGHT_MS ? after : carryOn(after);
  return sneak(after, ms, push);
}

/** For anyone who has read the card. */
export function skipIntro(escape: Escape): Escape {
  return escape.phase === 'intro' && escape.phaseMs >= SHORTEST_INTRO_MS ? startPhase(escape, 'sneaking') : escape;
}

function startPhase(escape: Escape, phase: Escape['phase']): Escape {
  return { ...escape, phase, phaseMs: 0 };
}

function sneak(escape: Escape, ms: number, push: Push): Escape {
  let now: Escape = {
    ...escape,
    msLeft: escape.msLeft - ms,
    graceMs: graceAfter(escape, ms),
    duckMs: Math.max(0, escape.duckMs - ms),
    stuckMs: Math.max(0, escape.stuckMs - ms),
  };
  now = { ...now, patience: calmDown(now, ms) };
  now = now.hidingIn ? sitInClass(now, now.hidingIn, ms) : walk(now, ms, push);
  // The stairs come first, so reaching them at the same moment as the bell or a guard is a win.
  if (isAtStairs(now)) return passStage(now);
  now = moveGuards(maybeAmbush(haunt(now, ms)), ms);
  if (isCaught(now)) return loseHeart(now);
  return now.msLeft > 0 ? now : { ...now, msLeft: 0, status: 'lost' };
}

/** Never runs out while a guard still stands over the player, so that one mistake can't cost 2 hearts. */
function graceAfter({ graceMs, guards, player }: Escape, ms: number): number {
  if (graceMs === 0) return 0;
  const isCrowded = guards.some((guard) => distance(guard, player) < REACH + 2);
  return Math.max(isCrowded ? 1 : 0, graceMs - ms);
}

// ---- The player ----

/** Directions to try when a wall is in the way, so the player slides along it. */
const SLIDES = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];
/** How far to the side the player is helped round a corner. */
const CORNER_HELP = [3, 6, 9] as const;

function walk(escape: Escape, ms: number, push: Push): Escape {
  const strength = Math.min(1, Math.hypot(push.x, push.y));
  if (strength === 0 || escape.stuckMs > 0) return escape;
  const { player, trail, duckMs, ducked } = escape;
  const speed = PLAYER_SPEED * strength * (duckMs > 0 ? DUCK_SLOWDOWN : 1);
  const next = nextStep(floorOf(escape), player, Math.atan2(push.y, push.x), (speed * ms) / 1000);
  if (!next) return escape;
  const banner = bannerBetween(escape, player, next);
  if (banner && duckMs === 0) return getTangled(escape, banner);
  const isNewSpot = distance(trail.at(-1)!, next) >= TRAIL_STEP;
  return {
    ...escape,
    player: next,
    ducked: banner ? ducked + 1 : ducked,
    walked: escape.walked + distance(player, next),
    trail: isNewSpot ? [...trail.slice(1 - AMBUSH.trail), next] : trail,
  };
}

// ---- Ducking ----

export function duck(escape: Escape): Escape {
  const { status, phase, hidingIn, duckMs, stuckMs } = escape;
  if (status !== 'playing' || phase !== 'sneaking' || hidingIn || duckMs > 0 || stuckMs > 0) return escape;
  return { ...escape, duckMs: DUCK_MS };
}

/** Banners still hanging in this stage. */
export const bannersUp = ({ stage, bannersDown }: Escape): readonly Banner[] =>
  (STAGES[stage].banners ?? []).filter(({ id }) => !bannersDown.includes(id));

/** The banner someone would meet between two spots, if any. */
export const bannerBetween = (escape: Escape, from: Point, to: Point): Banner | undefined =>
  bannersUp(escape).find((banner) => isInTheWay(banner, from, to));

/** The banner comes down, so it can't happen twice. */
function getTangled(escape: Escape, { id }: Banner): Escape {
  const after = { ...escape, stuckMs: STUCK_MS.player, bannersDown: [...escape.bannersDown, id] };
  return makeNoise(tell(after, pick(BANNER_LINES, escape.random)));
}

/** Moves the ghosts. They float over anyone who ducks, and scare anyone who doesn't. */
function haunt(escape: Escape, ms: number): Escape {
  const { player, hidingIn, graceMs, stuckMs, duckMs } = escape;
  const isSafe = hidingIn !== undefined || graceMs > 0 || stuckMs > 0;
  let { ducked } = escape;
  let isScared = false;
  const ghosts = escape.ghosts.map((before) => {
    const ghost = drift(before, player, ms);
    if (isSafe || !isNearGhost(ghost, player)) return ghost.isOverhead && !isNearGhost(ghost, player, 40) ? { ...ghost, isOverhead: false } : ghost;
    if (duckMs > 0 || ghost.isOverhead) {
      if (!ghost.isOverhead) ducked++;
      return { ...ghost, isOverhead: true };
    }
    isScared = true;
    return vanish(ghost);
  });
  const after = { ...escape, ghosts, ducked };
  return isScared ? makeNoise(tell({ ...after, stuckMs: STUCK_MS.player }, pick(BOO_LINES, escape.random))) : after;
}

/** Guards who hear it come to look, unless they are busy already. */
function makeNoise(escape: Escape): Escape {
  const { player } = escape;
  const way = wayTo(floorOf(escape), player, false);
  return {
    ...escape,
    guards: escape.guards.map((guard) =>
      isCalm(guard) && distance(guard, player) < NOISE_REACH ? { ...setMode(guard, 'investigate'), target: player, way } : guard,
    ),
  };
}

function nextStep(floor: Floor, from: Point, angle: number, far: number): Point | undefined {
  const isFree = ({ x, y }: Point) => fits(floor, x, y, PLAYER_RADIUS);
  for (const slide of SLIDES) {
    const next = along(from, angle + slide, far * Math.cos(slide));
    if (isFree(next)) return next;
  }
  // Caught on a corner: step to the side, but only if the way is open from there. A flat wall still stops the player.
  for (const aside of CORNER_HELP) {
    for (const side of [angle + Math.PI / 2, angle - Math.PI / 2]) {
      const beside = along(from, side, aside);
      if (isFree(beside) && isFree(along(beside, angle, PLAYER_RADIUS * 2))) return along(from, side, Math.min(far, aside));
    }
  }
  return undefined;
}

const along = (from: Point, angle: number, far: number): Point => ({
  x: from.x + Math.cos(angle) * far,
  y: from.y + Math.sin(angle) * far,
});

/** Whether this is the room with the key that the player still needs. */
export function hasKey(escape: Escape, room: string): boolean {
  const goal = currentGoal(escape);
  return goal.kind === 'key' && goal.room === room;
}

/** The room the player could hide in right now, if any. */
export function roomNearby(escape: Escape): HidingRoom | undefined {
  const { phase, player, hidingIn } = escape;
  if (phase !== 'sneaking' || hidingIn) return undefined;
  const near = HIDING_ROOMS.filter((room) => distance(room.door, player) < DOOR_REACH + 6 && patienceOf(escape, room.id) > 0)
    .map((room) => ({ room, far: distance(inFrontOf(room), player) }))
    .filter(({ room, far }) => far < DOOR_REACH && canSee(floorOf(escape), player, inFrontOf(room)));
  return near.sort((a, b) => a.far - b.far)[0]?.room;
}

export function patienceOf({ patience }: Escape, room: string): number {
  return patience[room] ?? PATIENCE_MS;
}

/** Hides in the nearest room, or comes out again. */
export function hideOrLeave(escape: Escape): Escape {
  if (escape.status !== 'playing' || escape.phase !== 'sneaking') return escape;
  if (escape.hidingIn) return { ...escape, hidingIn: undefined };
  if (escape.stuckMs > 0) return escape;
  const room = roomNearby(escape);
  if (!room) return escape;

  const hidden = { ...escape, hidingIn: room.id, player: inFrontOf(room), duckMs: 0 };
  if (!hasKey(escape, room.id)) return hidden;
  return tell({ ...hidden, goalIndex: escape.goalIndex + 1 }, 'You found the ROOF KEY! Now run to the stairs in Block 8A.');
}

function sitInClass(escape: Escape, room: string, ms: number): Escape {
  const left = patienceOf(escape, room) - ms;
  const after = { ...escape, patience: { ...escape.patience, [room]: Math.max(0, left) } };
  if (left > 0) return after;
  const lines = roomNamed(room).kind === 'wc' ? KNOCK_LINES : escape.stage === 3 ? GHOST_CLASS_LINES : TEACHER_LINES;
  return tell({ ...after, hidingIn: undefined }, pick(lines, escape.random));
}

/** Teachers slowly forget about the player. One who has thrown them out never does. */
function calmDown({ patience, hidingIn }: Escape, ms: number): Escape['patience'] {
  return Object.fromEntries(
    Object.entries(patience).map(([room, left]) => {
      const isForgiving = room !== hidingIn && left > 0;
      return [room, isForgiving ? Math.min(PATIENCE_MS, left + ms * FORGIVING) : left];
    }),
  );
}

function tell(escape: Escape, line: string): Escape {
  return { ...escape, news: { line, number: (escape.news?.number ?? 0) + 1 } };
}

/** How long until the gate at the stairs opens. Demo Mode has no gate. */
export const gateMsLeft = ({ stage, oneStageOnly, totalMs }: Escape): number =>
  oneStageOnly ? 0 : Math.max(0, STAGES[stage].gateOpensAtMs - totalMs);
export const isGateShut = (escape: Escape): boolean => gateMsLeft(escape) > 0;

function isAtStairs(escape: Escape): boolean {
  const goal = currentGoal(escape);
  if (goal.kind !== 'stairs' || escape.hidingIn || isGateShut(escape)) return false;
  return distance(escape.player, inFrontOf(roomNamed(goal.room))) < 14;
}

function passStage(escape: Escape): Escape {
  const passed = { ...escape, stagesPassed: escape.stagesPassed + 1 };
  if (escape.stage === 3) return startPhase(passed, 'roof');
  if (escape.oneStageOnly) return { ...passed, status: 'won' };
  return startStage(passed, escape.stage === 1 ? 2 : 3);
}

// ---- Being caught ----

function isCaught({ guards, player, hidingIn, graceMs, stage }: Escape): boolean {
  if (hidingIn || graceMs > 0) return false;
  return guards.some(
    ({ mode, ...guard }) => mode !== 'leave' && mode !== 'stuck' && distance(guard, player) < REACH && canSee(STAGES[stage].floor, guard, player),
  );
}

function loseHeart(escape: Escape): Escape {
  return startPhase(tell({ ...escape, hearts: escape.hearts - 1 }, pick(CAUGHT_LINES, escape.random)), 'caught');
}

/** After being caught: another try from the same spot, or the end. */
function carryOn(escape: Escape): Escape {
  if (escape.hearts === 0) return { ...escape, status: 'lost' };
  return {
    ...startPhase(escape, 'sneaking'),
    graceMs: GRACE_MS,
    stuckMs: 0,
    guards: escape.guards.map((guard) =>
      ['alert', 'chase', 'investigate', 'search'].includes(guard.mode) ? setMode(guard, afterSearch(guard)) : guard,
    ),
  };
}

// ---- The guards ----

/** Whether this guard is looking at the player, with nothing in between. */
export function sees(escape: Escape, guard: Guard): boolean {
  const { player, hidingIn, graceMs } = escape;
  if (hidingIn || graceMs > 0 || distance(guard, player) > SIGHT.far) return false;
  return Math.abs(turnBetween(guard.facing, angleTo(guard, player))) < SIGHT.side && canSee(floorOf(escape), guard, player);
}

const isCalm = ({ mode }: Guard): boolean => !['alert', 'chase', 'stuck', 'leave'].includes(mode);

function moveGuards(escape: Escape, ms: number): Escape {
  let { bannersDown, ghosts } = escape;
  const guards = escape.guards
    .map((before) => {
      const guard = moveGuard(escape, { ...before, modeMs: before.modeMs + ms }, ms / 1000);
      if (guard.mode !== 'chase') return guard;
      // Nobody looks up while running. Banners and ghosts stop guards too.
      const banner = bannerBetween({ ...escape, bannersDown }, before, guard);
      const ghost = ghosts.find((each) => isNearGhost(each, guard));
      if (banner) bannersDown = [...bannersDown, banner.id];
      if (ghost) ghosts = ghosts.map((each) => (each === ghost ? vanish(each) : each));
      return banner || ghost ? setMode(guard, 'stuck') : guard;
    })
    .filter((guard) => guard.mode !== 'leave' || guard.modeMs < AMBUSH.leaveMs);
  return { ...escape, guards, bannersDown, ghosts };
}

function moveGuard(escape: Escape, guard: Guard, seconds: number): Guard {
  const { player } = escape;
  if (isCalm(guard) && sees(escape, guard)) return { ...setMode(guard, 'alert'), target: player };

  switch (guard.mode) {
    case 'patrol':
      return patrol(escape, guard, seconds);
    case 'pause':
      return guard.modeMs < PAUSE_MS ? guard : setMode(guard, 'patrol');
    case 'alert': {
      const wait = guard.kind === 'ambush' ? AMBUSH.warningMs : ALERT_MS;
      return guard.modeMs < wait ? look(guard, guard.target, seconds) : setMode(guard, 'chase');
    }
    case 'chase':
      return chase(escape, guard, seconds);
    case 'investigate': {
      const { way, target } = guard;
      if (guard.modeMs < LISTEN_MS || !way) return look(guard, target, seconds);
      if (distance(guard, target) < 10) return setMode(guard, 'search');
      const spot = canSee(floorOf(escape), guard, target) ? target : nextSpot(way, guard, 3);
      return goTo(guard, spot, LOOK_SPEED, seconds);
    }
    case 'stuck':
      return guard.modeMs < STUCK_MS.guard ? guard : setMode(guard, 'search');
    case 'search': {
      if (guard.modeMs >= (guard.kind === 'ambush' ? AMBUSH.searchMs : SEARCH_MS)) return setMode(guard, afterSearch(guard));
      return { ...guard, facing: guard.facing + Math.cos(guard.modeMs / 250) * 2.4 * seconds };
    }
    case 'return': {
      const spot = routeOf(escape, guard)[guard.leg]!;
      if (canSee(floorOf(escape), guard, spot)) return setMode(guard, 'patrol');
      return goTo(guard, nextSpot(wayTo(floorOf(escape), spot), guard, 3), PATROL_SPEED, seconds);
    }
    case 'leave':
      return guard;
  }
}

/** Ambushers go home for a chai. Everyone else goes back to their patrol. */
const afterSearch = ({ kind }: Guard): Guard['mode'] => (kind === 'ambush' ? 'leave' : 'return');

const setMode = (guard: Guard, mode: Guard['mode']): Guard => ({ ...guard, mode, modeMs: 0 });

/** The first guards in each stage are its patrols, in order. */
function routeOf(escape: Escape, guard: Guard): readonly Point[] {
  return planOf(escape).patrols[guard.id - escape.guards[0]!.id]!;
}

function patrol(escape: Escape, guard: Guard, seconds: number): Guard {
  const route = routeOf(escape, guard);
  const spot = route[guard.leg]!;
  if (distance(guard, spot) > 3) return goTo(guard, spot, PATROL_SPEED, seconds);

  const next = guard.leg + guard.direction;
  if (route[next]) return { ...guard, leg: next };
  const direction = guard.direction === 1 ? -1 : 1;
  return { ...setMode(guard, 'pause'), direction, leg: guard.leg + direction };
}

function chase(escape: Escape, guard: Guard, seconds: number): Guard {
  const { player, hidingIn, graceMs, trail } = escape;
  const floor = floorOf(escape);
  const isAmbush = guard.kind === 'ambush';
  if (isAmbush && guard.modeMs > AMBUSH.runMs) return setMode(guard, 'search');

  const seesPlayer = !hidingIn && graceMs === 0 && canSee(floor, guard, player);
  if (seesPlayer) return { ...goTo(guard, player, isAmbush ? AMBUSH_SPEED : CHASE_SPEED, seconds), target: player };
  if (distance(guard, guard.target) > 4) {
    return goTo(guard, guard.target, isAmbush ? AMBUSH_SPEED : CHASE_SPEED, seconds);
  }
  // Only an ambusher keeps following round corners, in the player's own footsteps.
  if (isAmbush && !hidingIn) {
    const here = lastIndex(trail, (spot) => distance(spot, guard) < TRAIL_STEP * 1.5);
    const next = here === -1 ? undefined : trail[here + 1];
    if (next) return { ...guard, target: next };
  }
  return setMode(guard, 'search');
}

function goTo(guard: Guard, spot: Point, speed: number, seconds: number): Guard {
  const far = distance(guard, spot);
  if (far === 0) return guard;
  const part = Math.min(1, (speed * seconds) / far);
  return look({ ...guard, x: guard.x + (spot.x - guard.x) * part, y: guard.y + (spot.y - guard.y) * part }, spot, seconds);
}

/** Turns towards a spot, but not all at once. */
function look(guard: Guard, spot: Point, seconds: number): Guard {
  if (distance(guard, spot) < 1) return guard;
  const turn = turnBetween(guard.facing, angleTo(guard, spot));
  const most = TURN_SPEED * seconds;
  return { ...guard, facing: guard.facing + Math.max(-most, Math.min(most, turn)) };
}

const angleTo = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x);

/** The shortest turn from one angle to another, from -π to π. */
function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  if (turn > Math.PI) return turn - 2 * Math.PI;
  return turn < -Math.PI ? turn + 2 * Math.PI : turn;
}

// ---- "Peeche dekh!" ----

/** Sends a guard in from behind, but only when there is a room close enough to hide in. */
function maybeAmbush(escape: Escape): Escape {
  const { ambushesLeft, walked, hidingIn, graceMs, stuckMs, guards, player, trail, nextGuardId } = escape;
  if (ambushesLeft[0] === undefined || walked < ambushesLeft[0] || hidingIn || graceMs > 0 || stuckMs > 0) return escape;
  if (guards.some(({ mode }) => mode === 'alert' || mode === 'chase' || mode === 'investigate')) return escape;

  const spot = spotBehind(trail, player);
  if (!spot || !hasEscapeFrom(escape, spot)) return escape;
  const ambusher: Guard = {
    id: nextGuardId,
    kind: 'ambush',
    ...spot,
    facing: angleTo(spot, player),
    mode: 'alert',
    modeMs: 0,
    leg: 0,
    direction: 1,
    target: player,
  };
  return { ...escape, guards: [...guards, ambusher], ambushesLeft: ambushesLeft.slice(1), nextGuardId: nextGuardId + 1 };
}

/** A spot the player walked through a moment ago, still in a straight line from them. */
function spotBehind(trail: readonly Point[], player: Point): Point | undefined {
  return trail[lastIndex(trail, (spot) => distance(spot, player) >= AMBUSH.behind)];
}

/** Whether a room that still has patience is nearer to the player than to the ambusher. */
function hasEscapeFrom(escape: Escape, spot: Point): boolean {
  const { player } = escape;
  const floor = floorOf(escape);
  if (!canSee(floor, spot, player)) return false;
  return HIDING_ROOMS.some((room) => {
    const front = inFrontOf(room);
    const far = distance(front, player);
    return (
      far < AMBUSH.doorWithin &&
      far < distance(front, spot) &&
      patienceOf(escape, room.id) > AMBUSH.patienceMs &&
      !bannerBetween(escape, player, front) &&
      canSee(floor, player, front)
    );
  });
}

function lastIndex<T>(items: readonly T[], isWanted: (item: T) => boolean): number {
  for (let index = items.length - 1; index >= 0; index--) if (isWanted(items[index]!)) return index;
  return -1;
}

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)]!;
}

// ---- The result ----

/** Winning gives 400, plus 200 for each heart left. Losing gives 100 for each stage passed. */
export function score({ status, hearts, stagesPassed }: Escape): number {
  return status === 'won' ? 400 + 200 * hearts : 100 * stagesPassed;
}

/** Which of the Titles in index.ts the player earned. */
export function titleFor({ status, stage }: Escape): 'escaped' | 'lostToBoss' | 'lostEarly' {
  if (status === 'won') return 'escaped';
  return stage === 3 ? 'lostToBoss' : 'lostEarly';
}
