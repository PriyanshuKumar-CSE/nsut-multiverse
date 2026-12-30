// Stage 2: five penalties, and the player is the goalkeeper. No Phaser here. All times are in seconds.

import type { Side } from './cricket';

export const SHOTS = 5;
export const SAVES_NEEDED = 3;
/** From the start of the striker's run to the kick. */
export const KICK_AT = 0.65;
const CARD_TIME = 5;
const READY_TIME = 1.1;
const AFTER_TIME = 1.4;

export interface Football {
  readonly sport: 'football';
  readonly phase: 'card' | 'ready' | 'live' | 'after';
  readonly age: number;
  readonly saves: number;
  readonly shotsTaken: number;
  /** Where the ball is going. */
  readonly aim: Side;
  readonly isHigh: boolean;
  /** Missing until the player dives. There is only one dive for each shot. */
  readonly dive?: Side;
  readonly isSaved: boolean;
  readonly message: string;
  readonly result?: 'won' | 'lost';
}

type Random = () => number;

const newShot = (random: Random) =>
  ({ age: 0, aim: (Math.floor(random() * 3) - 1) as Side, isHigh: random() < 0.5, dive: undefined, isSaved: false, message: '' }) as const;

export const newFootball = (random: Random): Football => ({ sport: 'football', phase: 'card', saves: 0, shotsTaken: 0, ...newShot(random) });

/** Seconds from the kick to the goal. Each shot is faster than the last. */
export const flightOf = ({ shotsTaken }: Pick<Football, 'shotsTaken'>): number => 0.65 - 0.035 * shotsTaken;

export const skipCard = (football: Football): Football => (football.phase === 'card' ? { ...football, phase: 'ready', age: 0 } : football);

export const dive = (football: Football, side: Side): Football =>
  football.phase === 'live' && football.dive === undefined ? { ...football, dive: side } : football;

export function tickFootball(before: Football, seconds: number, random: Random): Football {
  const football = { ...before, age: before.age + seconds };
  const { phase, age, saves, shotsTaken, aim } = football;
  switch (phase) {
    case 'card':
      return age >= CARD_TIME ? skipCard(football) : football;
    case 'ready':
      return age >= READY_TIME ? { ...football, phase: 'live', age: 0 } : football;
    case 'live': {
      if (age < KICK_AT + flightOf(football)) return football;
      const isSaved = football.dive === aim;
      const goal = football.dive === undefined ? 'Frozen like the NSUT Wi-Fi.' : 'Goal! He read your mind.';
      return { ...football, phase: 'after', age: 0, isSaved, saves: saves + (isSaved ? 1 : 0), message: isSaved ? 'SAVED! Hands of steel.' : goal };
    }
    case 'after': {
      if (age < AFTER_TIME) return football;
      if (shotsTaken + 1 === SHOTS) return { ...football, shotsTaken: SHOTS, result: saves >= SAVES_NEEDED ? 'won' : 'lost' };
      return { ...football, ...newShot(random), phase: 'ready', shotsTaken: shotsTaken + 1 };
    }
  }
}
