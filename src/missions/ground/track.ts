// Stage 3: one lap of the running track. No Phaser here. All times are in seconds.
// The track is an oval around the middle of the ground. `lap` goes from 0 to a full turn, and `lane` is how far from the middle.

export const LAP = Math.PI * 2;
export const LAP_TIME = 42;
export const COINS_NEEDED = 15;
/** The oval is longer than it is wide. */
export const STRETCH = 1.32;
export const TRACK = { inside: 35, outside: 43.96 } as const;
const EDGE = { inside: 8, outside: 44.5 } as const;
const SPEED = { bumped: 2, grass: 3.3, run: 10.8, sprint: 15.6 } as const;
const STEERING = 7.7;
const ENERGY = { full: 100, sprint: -31, rest: 9, coin: 4 } as const;
const STREAK = 5;
const POINTS = { coin: 10, streak: 50 } as const;
const BUMP = { time: 1.5, slowFor: 0.72, speed: 1.8 } as const;
const REACH = { coin: { along: 1.02, across: 1.14 }, stall: { along: 0.7, across: 0.82 } } as const;
const CARD_TIME = 5;
const AFTER_TIME = 1.6;
const LONGEST_STEP = 1 / 60;

export interface Coin {
  readonly lap: number;
  readonly lane: number;
  readonly isTaken: boolean;
}

/** A society's stall. They walk slowly around the track to find new members. */
export interface Stall {
  readonly lap: number;
  readonly lane: number;
  /** The middle of its side to side walk. */
  readonly home: number;
  readonly speed: number;
  readonly isPassed: boolean;
}

export interface Steering {
  /** -1 is left, and 1 is right. */
  readonly side: number;
  readonly isSprinting: boolean;
}

export interface Track {
  readonly sport: 'track';
  readonly phase: 'card' | 'live' | 'after';
  readonly age: number;
  readonly lap: number;
  readonly lane: number;
  readonly speed: number;
  /** How far the player has run, for their steps. */
  readonly distance: number;
  /** Follows the steering smoothly. */
  readonly lean: number;
  readonly timeLeft: number;
  readonly coins: number;
  readonly points: number;
  /** Coins in a row without a bump. */
  readonly streak: number;
  readonly energy: number;
  readonly isSprinting: boolean;
  /** Seconds left of being slow after a bump. */
  readonly slowFor: number;
  readonly message: string;
  readonly messageFor: number;
  readonly allCoins: readonly Coin[];
  readonly stalls: readonly Stall[];
  readonly hasWon: boolean;
  readonly result?: 'won' | 'lost';
}

// Someone who never steers passes too few coins to win.
const COIN_LANES = [39.5, 37, 41.8, 42.6, 40.8, 36.6] as const;

export function newTrack(): Track {
  return {
    sport: 'track', phase: 'card', age: 0, lap: 0, lane: 39.5, speed: 0, distance: 0, lean: 0, timeLeft: LAP_TIME, coins: 0, points: 0,
    streak: 0, energy: ENERGY.full, isSprinting: false, slowFor: 0, message: '', messageFor: 0, hasWon: false,
    allCoins: Array.from({ length: 72 }, (_, index) => ({
      lap: ((index + 1) * LAP) / 74,
      lane: COIN_LANES[Math.floor(index / 4) % COIN_LANES.length]!,
      isTaken: false,
    })),
    stalls: Array.from({ length: 20 }, (_, index) => {
      const pair = Math.floor(index / 2);
      const home = 36.3 + ((index * 3 + pair) % 6) * 1.22;
      return { lap: 0.33 + pair * 0.599, lane: home, home, speed: 0.039 + 0.018 * (index % 3), isPassed: false };
    }),
  };
}

export const isOnGrass = ({ lane }: Track): boolean => lane < TRACK.inside || lane > TRACK.outside;

export const skipCard = (track: Track): Track => (track.phase === 'card' ? { ...track, phase: 'live', age: 0 } : track);

export function tickTrack(track: Track, seconds: number, steering: Steering): Track {
  // In small steps, so nobody runs through a coin or a stall on a slow computer.
  for (let left = seconds; left > 1e-9 && !track.result; left -= LONGEST_STEP) track = step(track, Math.min(left, LONGEST_STEP), steering);
  return track;
}

function step(before: Track, seconds: number, steering: Steering): Track {
  const track = { ...before, age: before.age + seconds };
  if (track.phase === 'card') return track.age >= CARD_TIME ? skipCard(track) : track;
  if (track.phase === 'after') return track.age >= AFTER_TIME ? { ...track, result: track.hasWon ? 'won' : 'lost' } : track;

  const moved = collect(bump(run(track, seconds, steering)));
  // The line comes first: crossing it as the time runs out still counts.
  if (moved.lap >= LAP) {
    const hasWon = moved.coins >= COINS_NEEDED;
    return finish(moved, hasWon, hasWon ? 'NSUT Track Star!' : `Need ${COINS_NEEDED} coins!`);
  }
  return moved.timeLeft <= 1e-9 ? finish({ ...moved, timeLeft: 0 }, false, 'Time up!') : moved;
}

const finish = (track: Track, hasWon: boolean, message: string): Track => ({
  ...track, phase: 'after', age: 0, hasWon, message, messageFor: AFTER_TIME, isSprinting: false,
});

function run(track: Track, seconds: number, { side, isSprinting: wantsToSprint }: Steering): Track {
  const lean = track.lean + (side - track.lean) * Math.min(1, seconds * 14);
  const lane = Math.max(EDGE.inside, Math.min(EDGE.outside, track.lane + seconds * lean * STEERING));
  const isSlow = isOnGrass({ ...track, lane });
  const isSprinting = wantsToSprint && track.energy > 1 && !isSlow && track.slowFor <= 0;
  const slowFor = track.slowFor - seconds;
  const goal = slowFor > 0 ? SPEED.bumped : isSlow ? SPEED.grass : isSprinting ? SPEED.sprint : SPEED.run;
  const speed = track.speed + (goal - track.speed) * Math.min(1, seconds * 7);
  const turn = Math.max(33, lane) * Math.hypot(Math.sin(track.lap), STRETCH * Math.cos(track.lap));
  return {
    ...track,
    lean, lane, isSprinting, slowFor, speed,
    energy: Math.min(ENERGY.full, Math.max(0, track.energy + seconds * (isSprinting ? ENERGY.sprint : ENERGY.rest))),
    timeLeft: track.timeLeft - seconds,
    messageFor: track.messageFor - seconds,
    lap: track.lap + (seconds * speed) / turn,
    distance: track.distance + seconds * speed,
    stalls: track.stalls.map((stall) => ({
      ...stall,
      lap: stall.lap + stall.speed * seconds,
      lane: stall.home + 0.55 * Math.sin(track.age * 2 + stall.home),
    })),
  };
}

const isTouching = (track: Track, thing: { lap: number; lane: number }, reach: { along: number; across: number }): boolean =>
  Math.abs(thing.lap - track.lap) * track.lane < reach.along && Math.abs(thing.lane - track.lane) < reach.across;

function bump(track: Track): Track {
  const hit = track.stalls.find((stall) => !stall.isPassed && isTouching(track, stall, REACH.stall));
  if (!hit) return track;
  return {
    ...track,
    stalls: track.stalls.map((stall) => (stall === hit ? { ...stall, isPassed: true } : stall)),
    timeLeft: track.timeLeft - BUMP.time,
    slowFor: BUMP.slowFor,
    speed: BUMP.speed,
    streak: 0,
    message: `Society stall!  −${BUMP.time} s`,
    messageFor: 1,
  };
}

function collect(track: Track): Track {
  const coin = track.allCoins.find((one) => !one.isTaken && isTouching(track, one, REACH.coin));
  if (!coin) return track;
  const streak = track.streak + 1;
  const points = streak % STREAK === 0 ? POINTS.streak : POINTS.coin;
  return {
    ...track,
    allCoins: track.allCoins.map((one) => (one === coin ? { ...one, isTaken: true } : one)),
    coins: track.coins + 1,
    streak,
    points: track.points + points,
    energy: Math.min(ENERGY.full, track.energy + ENERGY.coin),
    message: points === POINTS.streak ? `Streak!  +${points}` : `+${points}`,
    messageFor: 0.44,
  };
}
