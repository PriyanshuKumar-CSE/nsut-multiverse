import type { Stage } from '../../core/mission';
import {
  BUS_STOP,
  DOORS,
  ENTRANCE,
  LAB,
  NEAR_VIVA,
  canStand,
  distance,
  doorOf,
  justInside,
  roomById,
  seatNear,
  wayOutOf,
  type Place,
  type Seat,
  type Spot,
} from './building';
import { excuseFor, type Excuse } from './excuses';
import { watch, watchersOf, type Memory, type Role, type Watched, type Watcher } from './watchers';

// The rules of "Chit Happens". No Phaser here, so they can be tested by themselves. All times are in seconds.

/** The chits to take in each stage. */
export const STAGE_CHITS: Record<Stage, readonly number[]> = { 1: [1, 10], 2: [7], 3: [11] };
/** One clock for the whole Mission. */
export const TIME_LIMIT = 150;
export const DEMO_TIME_LIMIT = 45;
export const LIVES = 3;
export const EXCUSE_TIME = 7;
/** With this much doubt, no lecturer listens to an excuse. */
export const NO_EXCUSES_AT = 60;
export const CHAI_TIME = 8;
export const DECOY_TIME = 3.25;

const WALKING_SPEED = { corridor: 5.45, room: 4.36 } as const;
const FIRST_PLANES = 3;
const MOST_PLANES = 4;
const REACH = { door: 2.15, busStop: 2.2, item: 1.72, wayOut: 2 } as const;
/** Nobody notices the player for a moment after these. */
const SAFE = { start: 2, door: 1.6, chit: 2.2, caught: 3.5 } as const;
const LONGEST_STEP = 0.025;

export interface Heist {
  readonly status: 'playing' | 'won' | 'lost';
  readonly stage: Stage;
  readonly place: Place;
  readonly x: number;
  readonly z: number;
  /** 0 faces the player at the screen, and a quarter turn faces right. */
  readonly angle: number;
  readonly isWalking: boolean;
  readonly age: number;
  readonly timeLeft: number;
  /** Rooms whose chit is in the bag, oldest first. */
  readonly chits: readonly number[];
  /** Rooms whose chai is finished. */
  readonly chais: readonly number[];
  readonly planes: number;
  /** While this is above 0, a paper plane has everyone's attention. */
  readonly decoyFor: number;
  readonly thrownFrom: Spot;

  readonly seat?: Seat & { readonly stoodAt: Spot & { readonly angle: number } };
  /** Who sees the player right now. */
  readonly seenBy?: Role;
  /** The red bar: at 1 the player is caught. */
  readonly alarm: number;
  /** 0 to 100. */
  readonly doubt: number;
  /** Rooms that already believed an excuse. */
  readonly excusedIn: readonly number[];
  /** A lecturer is waiting for an answer, and the clock is stopped. */
  readonly excuse?: Excuse & { readonly timeLeft: number };
  /** How often guards caught the player, and how often lecturers and the camera did. */
  readonly guardCatches: number;
  readonly classStrikes: number;
  readonly safeFor: number;
  readonly memories: Readonly<Record<string, Memory>>;
  readonly delays: Readonly<Record<string, number>>;
  /** Where guards send the player back to. */
  readonly checkpoint: Spot;

  readonly message: string;
  readonly messageFor: number;
  /** Why it ended. */
  readonly reason: string;

  readonly oneStageOnly: boolean;
  readonly timeLimit: number;
  readonly random: () => number;
}

export function newHeist(stage: Stage, oneStageOnly: boolean, random: () => number): Heist {
  const start = stage === 1 ? ENTRANCE : NEAR_VIVA;
  const timeLimit = oneStageOnly ? DEMO_TIME_LIMIT : TIME_LIMIT;
  return {
    status: 'playing',
    stage,
    place: undefined,
    ...start,
    angle: stage === 1 ? Math.PI / 2 : 0,
    isWalking: false,
    age: 0,
    timeLeft: timeLimit,
    // Starting later means the earlier chits are already taken.
    chits: oneStageOnly ? [] : ([1, 2, 3] as const).filter((earlier) => earlier < stage).flatMap((earlier) => STAGE_CHITS[earlier]),
    chais: [],
    planes: FIRST_PLANES,
    decoyFor: 0,
    thrownFrom: start,
    alarm: 0,
    doubt: 0,
    excusedIn: [],
    guardCatches: 0,
    classStrikes: 0,
    safeFor: SAFE.start,
    memories: {},
    delays: {},
    checkpoint: start,
    message: `Walk to APJ ${STAGE_CHITS[stage][0]} and press E. M opens your map.`,
    messageFor: 6,
    reason: '',
    oneStageOnly,
    timeLimit,
    random,
  };
}

const say = (heist: Heist, message: string, messageFor = 3): Heist => ({ ...heist, message, messageFor });

/** The chits this attempt needs. */
export const chitsNeeded = ({ oneStageOnly, stage }: Heist): readonly number[] =>
  oneStageOnly ? STAGE_CHITS[stage] : [...STAGE_CHITS[1], ...STAGE_CHITS[2], ...STAGE_CHITS[3]];

/** The next room with a chit, or nothing if they are all in the bag. */
export const nextChit = (heist: Heist): number | undefined => chitsNeeded(heist).find((room) => !heist.chits.includes(room));

/** Rooms for other stages stay shut. A room that already gave its chit stays open. */
export const isShut = (heist: Heist, room: number): boolean =>
  roomById(room).chit !== undefined && !heist.chits.includes(room) && !STAGE_CHITS[heist.stage].includes(room);

/** What is waiting in this room. */
export function itemHere({ place, chits, chais }: Heist): 'chit' | 'chai' | undefined {
  if (place === undefined || chits.includes(place) || chais.includes(place)) return undefined;
  return roomById(place).chit ? 'chit' : 'chai';
}

/** The closest seat, or nothing if the player is already sitting. */
export const seatHere = (heist: Heist): Seat | undefined => (heist.seat ? undefined : seatNear(heist, heist.place));

export type Action =
  | { readonly kind: 'enter'; readonly room: number }
  | { readonly kind: 'leave' | 'chit' | 'chai' | 'bus' | 'sit' | 'stand' };

/** What E does here. */
export function actionHere(heist: Heist): Action | undefined {
  const { place } = heist;
  if (heist.seat) return { kind: 'stand' };
  if (place === undefined) {
    const door = DOORS.find((candidate) => distance(heist, candidate) < REACH.door);
    if (door) return { kind: 'enter', room: door.room };
    if (distance(heist, BUS_STOP) < REACH.busStop) return { kind: 'bus' };
  } else {
    const item = itemHere(heist);
    if (item && distance(heist, roomById(place).item) < REACH.item) return { kind: item };
    if (distance(heist, wayOutOf(place)) < REACH.wayOut) return { kind: 'leave' };
  }
  const seat = seatHere(heist);
  return seat && !seat.isTaken ? { kind: 'sit' } : undefined;
}

export function act(heist: Heist): Heist {
  if (!isFree(heist)) return heist;
  const action = actionHere(heist);
  switch (action?.kind) {
    case 'sit':
    case 'stand':
      return sitOrStand(heist);
    case 'enter':
      return enter(heist, action.room);
    case 'leave':
      return leave(heist);
    case 'chit':
      return takeChit(heist);
    case 'chai':
      return {
        ...say(heist, `+${CHAI_TIME} seconds. One chai. Zero sleep.`),
        chais: [...heist.chais, heist.place!],
        timeLeft: heist.timeLeft + CHAI_TIME,
        planes: heist.planes + 1,
      };
    case 'bus':
      if (nextChit(heist)) return say(heist, 'Conductor: “Four chits, or you’re walking to Dwarka Mor.”');
      return end(heist, 'won', 'The four chits spell BUNK. Your class rep planned a treasure hunt during a test.');
    default:
      return say(heist, heist.place === undefined ? 'Walk up to a numbered door.' : 'Stand next to the ring, or the way out.', 1.5);
  }
}

/** With every chit in the bag, the guards look further. */
const watchedIn = (heist: Heist): Watched => ({ ...heist, isRush: !nextChit(heist) });

/** Everyone in this place who is looking for the player. */
export const watchersNow = (heist: Heist): Watcher[] => watchersOf(watchedIn(heist));

/** Playing, and nobody is waiting for an answer. */
const isFree = ({ status, excuse }: Heist): boolean => status === 'playing' && !excuse;

const end = (heist: Heist, status: 'won' | 'lost', reason: string): Heist => ({ ...heist, status, reason, isWalking: false });

/** Everyone forgets the player at a door. */
const throughDoor = { memories: {}, delays: {}, seenBy: undefined, alarm: 0, decoyFor: 0, safeFor: SAFE.door, isWalking: false } as const;

function enter(heist: Heist, room: number): Heist {
  if (isShut(heist, room)) return say(heist, `APJ ${room} is full right now. Get the chit from APJ ${nextChit(heist)} first.`);
  return { ...say(heist, roomById(room).tip, 4), ...throughDoor, ...justInside(room), place: room, angle: Math.PI };
}

function leave(heist: Heist): Heist {
  const door = doorOf(heist.place!);
  const outside = { x: door.x, z: door.z + (door.isFront ? -1 : 1) };
  const left = { ...heist, ...throughDoor, ...outside, place: undefined, checkpoint: outside, angle: door.isFront ? Math.PI : 0 };
  const isStageDone = STAGE_CHITS[heist.stage].every((room) => heist.chits.includes(room));
  if (isStageDone && heist.oneStageOnly) return end(left, 'won', 'Two examiners, one chit, and nobody asked you a single question.');
  if (isStageDone && heist.stage === 3) return say(left, 'B U N K! Run to the bus stop at the bottom left!', 5);
  if (!isStageDone) return say(left, `Next: APJ ${nextChit(heist)}. M opens your map.`);
  const stage = heist.stage === 1 ? 2 : 3;
  return say({ ...left, stage }, `Next: APJ ${STAGE_CHITS[stage][0]}. M opens your map.`);
}

function takeChit(heist: Heist): Heist {
  const { id, chit } = roomById(heist.place!);
  return {
    ...say(heist, `“${chit!.letter}” is in the bag. ${chit!.joke}`, 4),
    chits: [...heist.chits, id],
    planes: Math.max(heist.planes, Math.min(MOST_PLANES, heist.planes + 1)),
    safeFor: SAFE.chit,
  };
}

export function sitOrStand(heist: Heist): Heist {
  if (!isFree(heist)) return heist;
  if (heist.seat) return { ...say(heist, 'Back on your feet. Watch the cones.', 1.35), ...heist.seat.stoodAt, seat: undefined };
  const seat = seatHere(heist);
  if (!seat) return say(heist, 'Get closer to an empty seat first.', 1.2);
  if (seat.isTaken) return say(heist, 'Seat taken. Move beside an empty chair.', 1.7);
  return {
    ...say(heist, 'Head down. Look like you understand the derivation.', 2),
    seat: { ...seat, stoodAt: { x: heist.x, z: heist.z, angle: heist.angle } },
    x: seat.x,
    z: seat.z,
    angle: seat.isBench ? 0 : Math.PI,
    isWalking: false,
    doubt: heist.seenBy ? Math.min(100, heist.doubt + 8) : heist.doubt,
    seenBy: undefined,
  };
}

/** Everyone but the camera looks at the plane for a while. */
export function throwPlane(heist: Heist): Heist {
  if (!isFree(heist) || heist.decoyFor > 0) return heist;
  if (heist.planes === 0) return say(heist, 'Out of paper planes. Chits and chai give you more.');
  const isDaring = heist.seenBy && heist.place !== undefined;
  return {
    ...say(heist, heist.place === LAB ? 'Professor distracted. CCTV has no sense of humour.' : '“Who threw that?” Move now!', 2.4),
    doubt: isDaring ? Math.min(100, heist.doubt + 12) : heist.doubt,
    memories: {},
    planes: heist.planes - 1,
    decoyFor: DECOY_TIME,
    alarm: 0,
    thrownFrom: { x: heist.x, z: heist.z },
  };
}

/** `choice` is nothing when the time to answer runs out. */
export function answer(heist: Heist, choice: number | undefined): Heist {
  const { excuse, place } = heist;
  if (!excuse || place === undefined) return heist;
  const answered = { ...heist, excuse: undefined };
  if (choice === excuse.good) {
    return {
      ...say(answered, '“Fine. Just this once.” This room will remember you.', 4),
      ...forgotten,
      excusedIn: [...heist.excusedIn, place],
      doubt: Math.min(100, heist.doubt + 16),
    };
  }
  const struck = strike(answered, excuse.askedBy);
  if (struck.status === 'lost') return struck;
  return say(struck, choice === undefined ? 'Silence is not an excuse. −1 chance.' : '“Very creative. Write that in the register.” −1 chance.');
}

/** After being caught, everyone looks away for a moment. */
const forgotten = { alarm: 0, safeFor: SAFE.caught, seenBy: undefined, memories: {}, isWalking: false } as const;

/** `direction` is from 0 (standing) to 1 (full speed) each way. */
export function tick(heist: Heist, seconds: number, direction: Spot = { x: 0, z: 0 }): Heist {
  // In small steps, so nobody walks through anything on a slow computer.
  for (let left = seconds; left > 1e-9 && heist.status === 'playing'; left -= LONGEST_STEP) {
    heist = step(heist, Math.min(left, LONGEST_STEP), direction);
  }
  return heist;
}

function step(heist: Heist, seconds: number, direction: Spot): Heist {
  if (heist.excuse) {
    const timeLeft = heist.excuse.timeLeft - seconds;
    return timeLeft > 0 ? { ...heist, excuse: { ...heist.excuse, timeLeft } } : answer(heist, undefined);
  }

  const timeLeft = heist.timeLeft - seconds;
  if (timeLeft <= 1e-9) return end({ ...heist, timeLeft: 0 }, 'lost', 'The bus left. Your friend sent a photo of your empty seat.');
  const walked = walk(
    {
      ...heist,
      timeLeft,
      age: heist.age + seconds,
      messageFor: heist.messageFor - seconds,
      decoyFor: heist.decoyFor - seconds,
      safeFor: heist.safeFor - seconds,
    },
    seconds,
    direction,
  );

  const isHidden = walked.seat !== undefined || walked.safeFor > 0;
  const { seenBy, memories, delays } = watch(watchedIn(walked), seconds, isHidden);
  const isInClass = walked.place !== undefined;
  const doubt = isInClass ? walked.doubt + seconds * doubtSpeed(walked, seenBy !== undefined) : walked.doubt;
  const alarm = walked.alarm + seconds * alarmSpeed(walked, seenBy !== undefined);
  const next: Heist = {
    ...walked,
    memories,
    delays,
    seenBy: seenBy?.role,
    // Every excuse leaves some doubt that never goes away.
    doubt: Math.min(100, Math.max(18 * walked.excusedIn.length, doubt)),
    alarm: Math.min(1, Math.max(0, alarm)),
  };
  return seenBy && next.alarm >= 1 ? caught(next, seenBy.role) : next;
}

function walk(heist: Heist, seconds: number, direction: Spot): Heist {
  if (heist.seat) return heist;
  const speed = heist.place === undefined ? WALKING_SPEED.corridor : WALKING_SPEED.room;
  const pace = (speed * seconds) / Math.max(1, Math.hypot(direction.x, direction.z));
  let { x, z } = heist;
  // One way at a time, to slide along walls.
  if (canStand({ x: x + direction.x * pace, z }, heist.place)) x += direction.x * pace;
  if (canStand({ x, z: z + direction.z * pace }, heist.place)) z += direction.z * pace;
  const [dx, dz] = [x - heist.x, z - heist.z];
  const isWalking = Math.hypot(dx, dz) > 0.0001;
  return { ...heist, x, z, isWalking, angle: isWalking ? Math.atan2(dx, dz) : heist.angle };
}

function doubtSpeed({ isWalking, seat }: Heist, isSeen: boolean): number {
  if (isSeen) return isWalking ? 26 : 21;
  return seat ? -10 : -0.65;
}

function alarmSpeed({ isWalking, seat, place, doubt }: Heist, isSeen: boolean): number {
  if (!isSeen) return seat ? -1.65 : -0.49;
  if (place === undefined) return isWalking ? 0.88 : 0.68;
  return 0.8 + doubt * 0.005;
}

function caught(heist: Heist, by: Role): Heist {
  if (by === 'Guard') return warnedByGuard(heist);
  const { place, doubt, excusedIn, random } = heist;
  const canTalk = by !== 'CCTV' && doubt < NO_EXCUSES_AT && place !== undefined && !excusedIn.includes(place);
  if (!canTalk) return strike(heist, by);
  return { ...heist, isWalking: false, excuse: { ...excuseFor(place, by, random), timeLeft: EXCUSE_TIME } };
}

function warnedByGuard(heist: Heist): Heist {
  const guardCatches = heist.guardCatches + 1;
  const warned = { ...heist, ...forgotten, guardCatches };
  if (guardCatches >= LIVES) return end(warned, 'lost', 'Third entry in the security register. The guard keeps your ID card.');
  const line = guardCatches === 1 ? '“Lost, fresher? Take the correct staircase.”' : '“Wrong staircase AGAIN? I wrote down your roll number.”';
  return say({ ...warned, ...heist.checkpoint }, `ID warning ${guardCatches} of ${LIVES}. ${line}`, 4.4);
}

function strike(heist: Heist, by: string): Heist {
  const classStrikes = heist.classStrikes + 1;
  const struck = { ...heist, ...forgotten, classStrikes };
  if (classStrikes >= LIVES) return end(struck, 'lost', `${by === 'CCTV' ? 'CCTV got your good side.' : `The ${by} kept your ID card.`} Your new elective: explaining this to the dean.`);
  const left = LIVES - classStrikes;
  return say({ ...struck, ...justInside(heist.place) }, `${by}: “ID card, please.” ${left} ${left === 1 ? 'chance' : 'chances'} left.`, 3.3);
}

export function score({ status, timeLeft, timeLimit, classStrikes, chits, oneStageOnly }: Heist): number {
  const points =
    status === 'won'
      ? 700 + (200 * timeLeft) / timeLimit + 50 * (LIVES - 1 - classStrikes)
      : (oneStageOnly ? 0 : chits.length) * 125;
  return Math.min(1000, Math.max(0, Math.round(points)));
}

export function titleFor({ status, guardCatches, classStrikes }: Heist): 'won' | 'caught' | 'lost' {
  if (status === 'won') return 'won';
  return guardCatches >= LIVES || classStrikes >= LIVES ? 'caught' : 'lost';
}
