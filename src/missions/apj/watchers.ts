// Guards, lecturers and the camera: where they are, where they look, and what they can see. No Phaser here.

import { END_SEM_ROOM, LAB, PASSAGE, ROW, VIVA_ROOM, furnitureIn, isCorridor, wallsOf, type Block, type Place, type Spot } from './building';

export type Role = 'Guard' | 'Professor' | 'Examiner' | 'CCTV';

export interface Watcher extends Spot {
  /** Its name in `memories`. */
  readonly key: string;
  readonly role: Role;
  /** 0 looks towards the player at the screen, and a quarter turn looks right. */
  readonly angle: number;
  /** How far it sees to each side, as an angle. */
  readonly arc: number;
  readonly range: number;
  /** It can't see anything now. */
  readonly isOff: boolean;
  readonly isMoving: boolean;
  readonly mood: 'patrolling' | 'tracking' | 'searching';
}

/** The last place a watcher saw the player. */
export interface Memory extends Spot {
  /** Seconds since then. */
  readonly lostFor: number;
}

/** What the watchers need to know. */
export interface Watched extends Spot {
  readonly place: Place;
  /** Seconds since the start. */
  readonly age: number;
  readonly decoyFor: number;
  readonly doubt: number;
  /** All the chits are taken, so the guards look further. */
  readonly isRush: boolean;
  readonly memories: Readonly<Record<string, Memory>>;
  /** Seconds each watcher stood still because it had seen the player. Their walk carries on from where it stopped. */
  readonly delays: Readonly<Record<string, number>>;
}

const DARK = { every: 8, from: 5 } as const;
/** The projector in APJ 11 keeps cutting the power. */
export const isBlackout = (place: Place, age: number): boolean => place === END_SEM_ROOM && age % DARK.every > DARK.from;

export function watchersOf(watched: Watched): Watcher[] {
  const { place } = watched;
  if (place === undefined) return guards(watched);
  const watchers = [lecturer(watched, 'Professor')];
  if (place === VIVA_ROOM) watchers.push(lecturer(watched, 'Examiner'));
  if (place === LAB) watchers.push(cctv(watched.age));
  return watchers;
}

function guards(watched: Watched): Watcher[] {
  type Walk = (seconds: number) => Pick<Watcher, 'x' | 'z' | 'angle' | 'arc' | 'range'>;
  const inRow = (index: number): Walk => (seconds) => {
    const phase = seconds * 0.52 + index * 2.1;
    return {
      x: (index % 2 ? 17 : -17) + 7.8 * Math.sin(phase),
      z: Math.floor(index / 2) * ROW - 0.35,
      angle: Math.atan2(Math.cos(phase) * 2.8, Math.sin(phase * 2.8)),
      arc: 0.59,
      range: 8.4,
    };
  };
  const inPassage = (side: number): Walk => (seconds) => {
    const phase = seconds * 0.29 + side;
    return {
      x: side * PASSAGE,
      z: ROW + 18.3 * Math.sin(phase),
      angle: Math.atan2(0.37 * Math.sin(phase * 4), Math.cos(phase)),
      arc: 0.52,
      range: 7.8,
    };
  };
  const nearEndSem: Walk = (seconds) => ({
    x: 34 + 5 * Math.sin(seconds * 0.65),
    z: 41.65,
    angle: Math.PI + Math.sin(seconds * 0.97) * 1.33,
    arc: 0.5,
    range: 8,
  });

  return [...[0, 1, 2, 3, 4, 5].map(inRow), inPassage(-1), inPassage(1), nearEndSem].map((walk, index) => {
    const key = `guard${index}`;
    const memory = watched.memories[key];
    const now = walk(watched.age - (watched.delays[key] ?? 0));
    return {
      ...now,
      ...(memory ? { angle: Math.atan2(memory.x - now.x, memory.z - now.z), arc: 0.42 } : {}),
      range: now.range + (watched.isRush ? 1 : 0),
      key,
      role: 'Guard',
      isOff: watched.decoyFor > 0,
      isMoving: !memory,
      mood: moodOf(memory),
    };
  });
}

const moodOf = (memory: Memory | undefined): Watcher['mood'] =>
  memory ? (memory.lostFor > 0 ? 'searching' : 'tracking') : 'patrolling';

/** Walks between the middle and the sides, and stops for a moment at each. */
function lecturer(watched: Watched, role: 'Professor' | 'Examiner'): Watcher {
  const { place, age, decoyFor } = watched;
  const isAtBack = role === 'Examiner';
  const memory = watched.memories[role];
  const seconds = (age - (watched.delays[role] ?? 0) + (isAtBack ? 3.2 : 0)) % 12;
  const walked = Math.min(1, (seconds % 3) / 1.38);
  const eased = walked * walked * (3 - 2 * walked);
  const between = (stops: readonly number[]) => {
    const [from = 0, to = 0] = stops.slice(Math.floor(seconds / 3));
    return from + (to - from) * eased;
  };
  const x = between([0, -5, 0, 5, 0]);
  const z = isAtBack ? 5.85 : -4.33;
  return {
    key: role,
    role,
    x,
    z,
    angle: memory ? Math.atan2(memory.x - x, memory.z - z) : (isAtBack ? Math.PI : 0) + between([0, -0.71, 0, 0.71, 0]),
    arc: memory ? 0.39 : 0.54,
    range: place === END_SEM_ROOM ? 17 : 13,
    isOff: isBlackout(place, age) || decoyFor > 0,
    isMoving: !memory && walked < 1,
    mood: moodOf(memory),
  };
}

/** Paper planes don't fool a camera. */
const cctv = (age: number): Watcher => ({
  key: 'CCTV',
  role: 'CCTV',
  x: 9.6,
  z: 3.25,
  angle: -1.63 + 0.95 * Math.sin(age * 1.7),
  arc: 0.36,
  range: 8.5,
  isOff: false,
  isMoving: false,
  mood: 'patrolling',
});

// ---- Sight. Furniture and walls block it. The picture of the cone uses the same sums, so it never lies about what is in the way. ----

/** How far someone at `from` can see this way before something is in front. `dx` and `dz` make a line of length 1. */
export function sightLine(from: Spot, dx: number, dz: number, range: number, place: Place, blocks = furnitureIn(place)): number {
  let far = range;
  if (place === undefined) {
    for (let along = 0.16; along < range; along += 0.16) {
      if (isCorridor({ x: from.x + dx * along, z: from.z + dz * along })) continue;
      far = along;
      break;
    }
  } else {
    const walls = wallsOf(place);
    if (dx) far = Math.min(far, (Math.sign(dx) * walls.x - from.x) / dx);
    if (dz) far = Math.min(far, (Math.sign(dz) * walls.z - from.z) / dz);
  }
  for (const block of blocks) far = Math.min(far, distanceInto(block, from, dx || 1e-8, dz || 1e-8));
  return far;
}

/** How far along the line this block starts, or Infinity if the line misses it. */
function distanceInto(block: Block, from: Spot, dx: number, dz: number): number {
  const [left, right] = [(block.x - from.x - block.width / 2) / dx, (block.x - from.x + block.width / 2) / dx];
  const [back, front] = [(block.z - from.z - block.depth / 2) / dz, (block.z - from.z + block.depth / 2) / dz];
  const enters = Math.max(Math.min(left, right), Math.min(back, front), 0);
  const leaves = Math.min(Math.max(left, right), Math.max(back, front));
  return enters <= leaves ? enters : Infinity;
}

/** Close enough to notice without looking. */
const TOO_CLOSE = 0.88;

export function canSee(watcher: Watcher, target: Spot, place: Place, blocks = furnitureIn(place)): boolean {
  const [x, z] = [target.x - watcher.x, target.z - watcher.z];
  const far = Math.hypot(x, z) || 0.001;
  if (watcher.isOff || far >= watcher.range) return false;
  const isInFront = x * Math.sin(watcher.angle) + z * Math.cos(watcher.angle) > far * Math.cos(watcher.arc);
  return (far < TOO_CLOSE || isInFront) && sightLine(watcher, x / far, z / far, far, place, blocks) >= far;
}

/** After losing the player, how long a watcher keeps looking at the last place. */
const searchTime = (doubt: number) => 2.6 + doubt * 0.014;

/** One moment of watching. Says who sees the player, and what every watcher now remembers. */
export function watch(
  watched: Watched,
  seconds: number,
  isHidden: boolean,
): { seenBy?: Watcher; memories: Record<string, Memory>; delays: Record<string, number> } {
  const memories = { ...watched.memories };
  const delays = { ...watched.delays };
  let seenBy: Watcher | undefined;
  for (const watcher of watchersOf(watched)) {
    const { key } = watcher;
    const memory = memories[key];
    if (memory) delays[key] = (delays[key] ?? 0) + seconds;
    if (watcher.isOff) {
      delete memories[key];
      continue;
    }
    // Once it has seen the player it keeps turning after them, until it gives up. Leaving the cone isn't enough:
    // only furniture, distance, a seat or a paper plane help.
    const looking = memory ? { ...watcher, angle: Math.atan2(watched.x - watcher.x, watched.z - watcher.z) } : watcher;
    if (!isHidden && canSee(looking, watched, watched.place)) {
      seenBy ??= watcher;
      if (watcher.role !== 'CCTV') memories[key] = { x: watched.x, z: watched.z, lostFor: 0 };
    } else if (memory) {
      const lostFor = memory.lostFor + seconds;
      if (lostFor > searchTime(watched.doubt)) delete memories[key];
      else memories[key] = { ...memory, lostFor };
    }
  }
  return { seenBy, memories, delays };
}
