import type { Stage } from '../../core/mission';
import { CROWD_SPOTS, Distances, MIDDLE, ROOMS, canStand, doorAt, doorstep, walk, type Box, type Point, type Room } from './building';

// The rules of "Which APJ?". No Phaser here, so they can be tested by themselves.

type Random = () => number;

export const STAGE_MS: Record<Stage, number> = { 1: 40_000, 2: 45_000, 3: 45_000 };
export const INTRO_MS = 4500;
/** How long the player sits in the class between stages. */
export const SEATED_MS = 2200;
export const WRONG_DOOR_MS = 5000;
const WALKING_SPEED = 160; // pixels in a second
const LECTURER_SPEED = 80;
/** How long a message stays up. */
const MESSAGE_MS = 3500;

const WIN_POINTS = 400;
const STAGE_POINTS = 200;
const ROOM_CHANGES: Record<Stage, number> = { 1: 0, 2: 1, 3: 2 };
const CROWDS: Record<Stage, number> = { 1: 0, 2: 2, 3: 2 };
/** A new room is about this far to walk. */
const WALK: Record<Stage, { shortest: number; longest: number }> = {
  1: { shortest: 2200, longest: 4400 },
  2: { shortest: 2200, longest: 4200 },
  3: { shortest: 2200, longest: 4000 },
};
/** Never closer than this, so it can't be the door the player is standing at. */
const NEVER_CLOSER = 600;
const LONGEST_STEP_MS = 40;

export const ENTRANCE: Point = { x: 110, y: 400 };
const LECTURER_DOORS: readonly Point[] = [
  { x: 110, y: 350 },
  { x: 2560, y: 350 },
  { x: 110, y: 1710 },
  { x: 3080, y: 1710 },
];

export interface Directions {
  readonly corridor: 0 | 1 | 2;
  readonly side: 'left' | 'right';
}

export interface Search {
  readonly status: 'playing' | 'won' | 'lost';
  readonly stage: Stage;
  readonly phase: 'intro' | 'searching' | 'seated';
  readonly phaseMs: number;
  readonly timeLeft: number;
  readonly player: Point;
  readonly isWalking: boolean;
  /** Where the class is now. */
  readonly room: Room;
  /** How many times the room will still change in this stage. */
  readonly changesLeft: number;
  readonly crowds: readonly Box[];
  /** All wrong doors in this attempt. */
  readonly wrongDoors: number;
  /** The last thing that happened, and when it goes away. */
  readonly message?: { readonly kind: 'wrong' | 'changed'; readonly msLeft: number };
  /** Only in stage 3. The same senior lies for the whole stage. */
  readonly seniors?: { readonly liar: 0 | 1; readonly say: readonly [Directions, Directions] };
  readonly lecturer?: Point;
  readonly lostTo?: 'time' | 'lecturer';
  readonly bonus: number;

  // Kept for the rules only.
  readonly oneStageOnly: boolean;
  readonly random: Random;
  /** The way to the room, around the crowds. */
  readonly way: Distances;
  /** The room changes once the player is this close to it. */
  readonly changeAt: number;
  /** A wrong door counts once, until the player walks away from it. */
  readonly triedDoor?: number;
}

export function newSearch(stage: Stage, oneStageOnly: boolean, random: Random): Search {
  return startStage({ stage, player: ENTRANCE, wrongDoors: 0, bonus: 0, oneStageOnly, random });
}

type CarriedOver = Pick<Search, 'stage' | 'player' | 'wrongDoors' | 'bonus' | 'oneStageOnly' | 'random'>;

function startStage({ stage, player, wrongDoors, bonus, oneStageOnly, random }: CarriedOver): Search {
  const crowds = placeCrowds(CROWDS[stage], player, random);
  const room = pickRoom({ stage, player, crowds, random });
  // The lecturer begins as far from the class as possible.
  const way = new Distances(doorstep(room), crowds);
  const lecturer = stage === 3 ? [...LECTURER_DOORS].sort((a, b) => way.from(b) - way.from(a))[0] : undefined;
  const liar = random() < 0.5 ? 0 : 1;
  return {
    status: 'playing',
    stage,
    phase: 'intro',
    phaseMs: 0,
    timeLeft: STAGE_MS[stage],
    player,
    isWalking: false,
    room,
    changesLeft: ROOM_CHANGES[stage],
    crowds,
    wrongDoors,
    seniors: stage === 3 ? { liar, say: giveDirections(room, liar, random) } : undefined,
    lecturer,
    bonus,
    oneStageOnly,
    random,
    way,
    changeAt: way.from(player) / 2,
    triedDoor: doorAt(player)?.id, // still at the door of the last class
  };
}

function pick<T>(options: readonly T[], random: Random): T {
  const chosen = options[Math.min(options.length - 1, Math.floor(random() * options.length))];
  if (chosen === undefined) throw new Error('There was nothing to pick from');
  return chosen;
}

/** Crowds never cut off any room. */
function placeCrowds(count: number, player: Point, random: Random): Box[] {
  const crowds: Box[] = [];
  let spots = CROWD_SPOTS.filter((spot) => Math.hypot(spot.x - player.x, spot.y - player.y) > 300);
  while (crowds.length < count && spots.length > 0) {
    const spot = pick(spots, random);
    spots = spots.filter((other) => other !== spot);
    const reach = new Distances(player, [...crowds, spot]);
    if (ROOMS.every((room) => reach.from(doorstep(room)) < Infinity)) crowds.push(spot);
  }
  return crowds;
}

/** Any room that isn't here or the one just left, a fair walk away, and that the lecturer won't reach much sooner. */
function pickRoom({ stage, player, crowds, random, leaving, lecturer, timeLeft = Infinity }: {
  stage: Stage;
  player: Point;
  crowds: readonly Box[];
  random: Random;
  leaving?: Room;
  lecturer?: Point;
  timeLeft?: number;
}): Room {
  const { shortest, longest } = WALK[stage];
  const forPlayer = new Distances(player, crowds);
  const forLecturer = lecturer && new Distances(lecturer, crowds);
  const options = ROOMS.filter((room) => room !== leaving)
    .map((room) => {
      const distance = forPlayer.from(doorstep(room));
      const lecturerMs = forLecturer ? (forLecturer.from(doorstep(room)) / LECTURER_SPEED) * 1000 : Infinity;
      // Enough for a wrong turn as well.
      const spareMs = Math.min(lecturerMs, timeLeft) - ((distance * 1.4) / WALKING_SPEED) * 1000 - 3000;
      return { room, distance, spareMs };
    })
    .filter(({ distance }) => distance >= NEVER_CLOSER);

  const good = options.filter(({ distance, spareMs }) => distance >= shortest && distance <= longest && spareMs > 0);
  if (good.length > 0) return pick(good, random).room;
  // Late in a stage there may be no such room, so give the kindest one.
  return options.reduce((kindest, option) => (option.spareMs > kindest.spareMs ? option : kindest)).room;
}

const placeOf = ({ corridor, x }: Room): Directions => ({ corridor, side: x < MIDDLE ? 'left' : 'right' });

function giveDirections(room: Room, liar: 0 | 1, random: Random): [Directions, Directions] {
  const truth = placeOf(room);
  const lies = ([0, 1, 2] as const)
    .flatMap((corridor) => (['left', 'right'] as const).map((side) => ({ corridor, side })))
    .filter(({ corridor, side }) => corridor !== truth.corridor || side !== truth.side);
  const lie = pick(lies, random);
  return liar === 0 ? [lie, truth] : [truth, lie];
}

/** `direction` is from 0 (standing) to 1 (full speed) each way. */
export function tick(search: Search, ms: number, direction: Point = { x: 0, y: 0 }): Search {
  // In small steps, so nobody walks through anything on a slow computer.
  for (let left = ms; left > 0 && search.status === 'playing'; left -= LONGEST_STEP_MS) {
    search = step(search, Math.min(left, LONGEST_STEP_MS), direction);
  }
  return search;
}

function step(search: Search, ms: number, direction: Point): Search {
  const phaseMs = search.phaseMs + ms;
  if (search.phase === 'intro') {
    return phaseMs < INTRO_MS ? { ...search, phaseMs } : { ...search, phase: 'searching', phaseMs: 0 };
  }
  if (search.phase === 'seated') {
    return phaseMs < SEATED_MS ? { ...search, phaseMs } : startStage({ ...search, stage: search.stage === 1 ? 2 : 3 });
  }

  const pace = (WALKING_SPEED * ms) / 1000;
  const player = walk(search.player, direction.x * pace, direction.y * pace, search.crowds);
  const isWalking = player.x !== search.player.x || player.y !== search.player.y;
  const door = doorAt(player);

  // Before the clock, so getting in at the last moment counts.
  if (door === search.room) return getIn({ ...search, player, isWalking: false });

  const messageLeft = (search.message?.msLeft ?? 0) - ms;
  let next: Search = {
    ...search,
    phaseMs,
    player,
    isWalking,
    timeLeft: search.timeLeft - ms,
    message: search.message && messageLeft > 0 ? { ...search.message, msLeft: messageLeft } : undefined,
    triedDoor: door?.id,
    lecturer: search.lecturer && moveLecturer(search.lecturer, search.way, ms),
  };
  if (door && door.id !== search.triedDoor) {
    next = {
      ...next,
      timeLeft: next.timeLeft - WRONG_DOOR_MS,
      wrongDoors: next.wrongDoors + 1,
      message: { kind: 'wrong', msLeft: MESSAGE_MS },
    };
  }
  if (next.timeLeft <= 0) return { ...next, timeLeft: 0, status: 'lost', lostTo: 'time', isWalking: false };
  if (next.lecturer && next.way.from(next.lecturer) <= 0) return { ...next, status: 'lost', lostTo: 'lecturer', isWalking: false };
  if (next.changesLeft > 0 && next.way.from(player) <= next.changeAt) return changeRoom(next);
  return next;
}

function moveLecturer(at: Point, way: Distances, ms: number): Point {
  const { x, y } = way.nextStep(at);
  const distance = Math.hypot(x - at.x, y - at.y);
  const pace = Math.min(1, (LECTURER_SPEED * ms) / 1000 / Math.max(distance, 0.001));
  return { x: at.x + (x - at.x) * pace, y: at.y + (y - at.y) * pace };
}

function changeRoom(search: Search): Search {
  const { stage, player, crowds, random, room: leaving, lecturer, timeLeft, seniors } = search;
  const room = pickRoom({ stage, player, crowds, random, leaving, lecturer, timeLeft });
  const way = new Distances(doorstep(room), crowds);
  return {
    ...search,
    room,
    way,
    changesLeft: search.changesLeft - 1,
    changeAt: way.from(player) / 2,
    message: { kind: 'changed', msLeft: MESSAGE_MS },
    seniors: seniors && { ...seniors, say: giveDirections(room, seniors.liar, random) },
  };
}

function getIn(search: Search): Search {
  const { stage, timeLeft, oneStageOnly } = search;
  const bonus = search.bonus + (STAGE_POINTS * timeLeft) / STAGE_MS[stage];
  const seated: Search = { ...search, bonus, phase: 'seated', phaseMs: 0, message: undefined };
  return stage === 3 || oneStageOnly ? { ...seated, status: 'won' } : seated;
}

/** How many seconds until the lecturer walks in. */
export const lecturerSeconds = ({ lecturer, way }: Search): number | undefined =>
  lecturer && Math.ceil(way.from(lecturer) / LECTURER_SPEED);

export function score({ status, bonus }: Search): number {
  return Math.min(1000, Math.max(0, Math.round((status === 'won' ? WIN_POINTS : 0) + bonus)));
}

export function titleFor({ status, wrongDoors }: Search): 'won' | 'wrongClass' | 'lost' {
  if (status === 'won') return 'won';
  return wrongDoors >= 3 ? 'wrongClass' : 'lost';
}

/** Two free places beside the player, for the seniors to stand. Not so close together that one hides the other. */
export function placesBeside(player: Point, crowds: readonly Box[]): Point[] {
  const places: Point[] = [];
  for (const [dx, dy] of [[-90, 0], [90, 0], [-90, 60], [90, 60], [-90, -60], [90, -60], [180, 0], [-180, 0], [180, 60], [-180, 60]] as const) {
    const place = { x: player.x + dx, y: player.y + dy };
    if (canStand(place, crowds) && places.every(({ x }) => Math.abs(x - place.x) >= 80)) places.push(place);
  }
  return places.slice(0, 2);
}
