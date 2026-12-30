// Stage 1: three run chases. No Phaser here. All times are in seconds.

export type Side = -1 | 0 | 1;
export type Kind = 'FAST' | 'OFF SPIN' | 'LEG SPIN' | 'YORKER' | 'BOUNCER' | 'SWING';

export const TARGETS = [13, 17, 21] as const;
export const BALLS = 6;
/** From the start of the bowler's run to letting go of the ball. */
export const RUN_UP = 0.285;
/** How far from perfect a hit may be. A power shot needs better timing. */
export const WINDOWS = {
  normal: { sweetSpot: 0.055, perfect: 0.088, good: 0.155, late: 0.21 },
  power: { sweetSpot: 0.069, perfect: 0.069, good: 0.124, late: 0.124 },
} as const;
const CARD_TIME = { first: 5, next: 3 } as const;
const READY_TIME = 1.2;
const AFTER_TIME = 1.3;

export interface Ball {
  readonly kind: Kind;
  /** Where to hit it. */
  readonly line: Side;
  readonly kmh: number;
  /** Seconds from the bowler's hand to the bat. */
  readonly flight: number;
  /** How far along the way it bounces, from 0 to 1. */
  readonly bounce: number;
  /** How high it is at the bat. */
  readonly height: number;
}

export interface Shot {
  readonly runs: number;
  readonly aim: Side;
  readonly isPower: boolean;
  readonly isBlocked: boolean;
  /** The player didn't swing at all. */
  readonly isLeft: boolean;
  readonly message: string;
}

export interface Cricket {
  readonly sport: 'cricket';
  /** `card` says what to do, `ready` shows the next ball, `live` is the ball itself, and `after` is what happened. */
  readonly phase: 'card' | 'ready' | 'live' | 'after';
  /** Seconds in this phase. */
  readonly age: number;
  readonly chase: 0 | 1 | 2;
  /** How many chases there are. The demo has only two. */
  readonly chases: 2 | 3;
  readonly runs: number;
  readonly ballsBowled: number;
  readonly over: readonly Kind[];
  readonly ball: Ball;
  /** The side where a dog or a football match is in the way. 0 is nowhere. */
  readonly blocked: Side;
  readonly shot?: Shot;
  readonly extraRuns: number;
  readonly blockedShots: number;
  readonly result?: 'won' | 'lost';
}

type Random = () => number;

const KINDS: readonly Kind[] = ['FAST', 'OFF SPIN', 'LEG SPIN', 'YORKER', 'BOUNCER', 'SWING'];
const OVERS = [[0, 1, 0, 2, 3, 4], [2, 0, 1, 4, 3, 5], [5, 3, 4, 1, 0, 2]] as const;

function mixOver(chase: 0 | 1 | 2, random: Random): Kind[] {
  let over: number[] = [...OVERS[chase]];
  const swap = (a: number, b: number) => ([over[a], over[b]] = [over[b]!, over[a]!]);
  for (let last = 5; last > 2; last--) swap(last, 2 + Math.floor(random() * (last - 1)));
  if (chase === 2) over = [5, 3, 4, ...over.filter((kind) => ![3, 4, 5].includes(kind))];
  if (random() < 0.5) swap(0, 1);
  return over.map((kind) => KINDS[kind]!);
}

const isSpin = (kind: Kind): boolean => kind === 'OFF SPIN' || kind === 'LEG SPIN';

function bowl(kind: Kind, chase: number, random: Random): Ball {
  const either: Side = random() < 0.5 ? -1 : 1;
  const line: Side = kind === 'OFF SPIN' ? 1 : kind === 'LEG SPIN' ? -1 : kind === 'YORKER' ? 0 : either;
  const slowest = isSpin(kind) ? 87 : kind === 'SWING' ? 122 : 136;
  const kmh = Math.round(slowest + chase * 5 + random() * 10);
  return {
    kind,
    line,
    kmh,
    flight: 65 / kmh,
    bounce: kind === 'YORKER' ? 0.94 : kind === 'BOUNCER' ? 0.48 : isSpin(kind) ? 0.59 : 0.75,
    height: kind === 'BOUNCER' ? 1.58 : kind === 'YORKER' ? 0.2 : 0.83,
  };
}

/** The next ball, and whoever is in the way of one side. It is never the side to hit to. */
function nextBall(chase: 0 | 1 | 2, kind: Kind, random: Random): Pick<Cricket, 'ball' | 'blocked'> {
  const ball = bowl(kind, chase, random);
  if (chase === 0) return { ball, blocked: 0 };
  const either: Side = random() < 0.5 ? -1 : 1;
  return { ball, blocked: either === ball.line ? (-either as Side) : either };
}

function newChase(chase: 0 | 1 | 2, random: Random, { chases, extraRuns, blockedShots }: Pick<Cricket, 'chases' | 'extraRuns' | 'blockedShots'>): Cricket {
  const over = mixOver(chase, random);
  return {
    sport: 'cricket', phase: 'card', age: 0, chase, chases, runs: 0, ballsBowled: 0, over, ...nextBall(chase, over[0]!, random), extraRuns, blockedShots,
  };
}

export const newCricket = (random: Random, chases: 2 | 3 = 3): Cricket => newChase(0, random, { chases, extraRuns: 0, blockedShots: 0 });

export const skipCard = (cricket: Cricket): Cricket => (cricket.phase === 'card' ? { ...cricket, phase: 'ready', age: 0 } : cricket);

/** Seconds since the ball reached the bat. Less than 0 is before. */
export const timing = ({ age, ball }: Cricket): number => age - RUN_UP - ball.flight;

/** `age` is when the player hit, if that was a little earlier. */
export function swing(before: Cricket, aim: Side, isPower: boolean, age = before.age): Cricket {
  if (before.phase !== 'live') return before;
  const cricket = { ...before, age };
  const { ball, blocked, chase } = cricket;
  const offset = timing(cricket);
  const { sweetSpot, perfect, good, late } = WINDOWS[isPower ? 'power' : 'normal'];
  const error = Math.abs(offset);
  const isMatched = aim === ball.line;
  const shot = (runs: number, message: string, isBlocked = false) =>
    settle(cricket, { runs, aim, isPower, isBlocked, isLeft: false, message });

  if (blocked !== 0 && aim === blocked && error < WINDOWS.normal.late) {
    return shot(0, chase === 1 ? 'Dog takes the ball. Again.' : 'Offside! Wrong sport.', true);
  }
  if (aim * ball.line < 0) return shot(0, 'Wrong side! Read the turn.');

  let runs = 0;
  if (error < perfect) runs = isMatched ? (error < sweetSpot ? 6 : 4) : isPower ? 4 : 2;
  else if (error < good) runs = isMatched ? 4 : 1;
  else if (error < late) runs = 1;
  if (runs === 6) return shot(6, isPower ? 'MAXIMUM! Over APJ!' : 'SIX! Sweet spot!');
  if (runs === 4) return shot(4, 'FOUR! Through the gap!');
  if (runs > 0) return shot(runs, `+${runs}  •  ${isMatched ? 'Quick single' : 'Inside edge'}`);
  return shot(0, offset < 0 ? 'Too early!' : 'Too late!');
}

const settle = (cricket: Cricket, shot: Shot): Cricket => ({
  ...cricket,
  phase: 'after',
  age: 0,
  shot,
  runs: cricket.runs + shot.runs,
  ballsBowled: cricket.ballsBowled + 1,
  blockedShots: cricket.blockedShots + (shot.isBlocked ? 1 : 0),
});

export function tickCricket(before: Cricket, seconds: number, random: Random): Cricket {
  const cricket = { ...before, age: before.age + seconds };
  const { phase, age, chase, chases, runs, ballsBowled, over, extraRuns, blockedShots } = cricket;
  switch (phase) {
    case 'card':
      return age >= (chase === 0 ? CARD_TIME.first : CARD_TIME.next) ? skipCard(cricket) : cricket;
    case 'ready':
      return age >= READY_TIME ? { ...cricket, phase: 'live', age: 0, shot: undefined } : cricket;
    case 'live':
      if (timing(cricket) <= WINDOWS.normal.late) return cricket;
      return settle(cricket, { runs: 0, aim: 0, isPower: false, isBlocked: false, isLeft: true, message: 'Dot ball. Bat on airplane mode?' });
    case 'after': {
      if (age < AFTER_TIME) return cricket;
      const target = TARGETS[chase];
      if (runs >= target) {
        const extra = extraRuns + runs - target;
        if (chase + 1 === chases) return { ...cricket, extraRuns: extra, result: 'won' };
        return newChase(chase === 0 ? 1 : 2, random, { chases, extraRuns: extra, blockedShots });
      }
      if (ballsBowled === BALLS) return { ...cricket, result: 'lost' };
      return { ...cricket, phase: 'ready', age: 0, ...nextBall(chase, over[ballsBowled]!, random) };
    }
  }
}
