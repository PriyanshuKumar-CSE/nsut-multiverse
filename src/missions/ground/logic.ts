import type { Stage } from '../../core/mission';
import { newCricket, skipCard as skipCricketCard, swing, tickCricket, type Cricket, type Side } from './cricket';
import { SAVES_NEEDED, dive, newFootball, skipCard as skipFootballCard, tickFootball, type Football } from './football';
import { newTrack, skipCard as skipTrackCard, tickTrack, type Steering, type Track } from './track';

// "Match Day": three sports, one after the other. Losing any of them ends the Mission. No Phaser here.

export interface MatchDay {
  readonly status: 'playing' | 'won' | 'lost';
  readonly stage: Stage;
  /** The sport of this stage. */
  readonly now: Cricket | Football | Track;
  /** From the sports that are over. */
  readonly extraRuns: number;
  readonly blockedShots: number;
  readonly extraSaves: number;
  readonly trackPoints: number;
  /** Why it ended. */
  readonly reason: string;
  readonly oneStageOnly: boolean;
  readonly random: () => number;
}

export function newMatchDay(stage: Stage, oneStageOnly: boolean, random: () => number): MatchDay {
  return {
    status: 'playing', stage, now: sportOf(stage, random, oneStageOnly), extraRuns: 0, blockedShots: 0, extraSaves: 0, trackPoints: 0, reason: '', oneStageOnly, random,
  };
}

const sportOf = (stage: Stage, random: () => number, isShort = false) =>
  (stage === 1 ? newCricket(random, isShort ? 2 : 3) : stage === 2 ? newFootball(random) : newTrack());

/** Hits or dives to one side. A power shot is only for cricket, and so is `age`: when the player hit, if that was a little earlier. */
export function play(day: MatchDay, side: Side, isPower = false, age?: number): MatchDay {
  const { now } = day;
  if (day.status !== 'playing') return day;
  if (now.sport === 'cricket') return { ...day, now: swing(now, side, isPower, age) };
  if (now.sport === 'football') return { ...day, now: dive(now, side) };
  return day;
}

/** Closes the card that explains a sport. */
export function skipCard(day: MatchDay): MatchDay {
  const { now } = day;
  if (now.sport === 'cricket') return { ...day, now: skipCricketCard(now) };
  if (now.sport === 'football') return { ...day, now: skipFootballCard(now) };
  return { ...day, now: skipTrackCard(now) };
}

const STANDING: Steering = { side: 0, isSprinting: false };

export function tick(day: MatchDay, seconds: number, steering = STANDING): MatchDay {
  if (day.status !== 'playing') return day;
  const now = tickSport(day, seconds, steering);
  return now.result ? afterSport({ ...day, now }, now.result) : { ...day, now };
}

function tickSport({ now, random }: MatchDay, seconds: number, steering: Steering) {
  if (now.sport === 'cricket') return tickCricket(now, seconds, random);
  if (now.sport === 'football') return tickFootball(now, seconds, random);
  return tickTrack(now, seconds, steering);
}

function afterSport(before: MatchDay, result: 'won' | 'lost'): MatchDay {
  const { now } = before;
  const day: MatchDay = {
    ...before,
    ...(now.sport === 'cricket' && { extraRuns: now.extraRuns, blockedShots: now.blockedShots }),
    ...(now.sport === 'football' && { extraSaves: Math.max(0, now.saves - SAVES_NEEDED) }),
    ...(now.sport === 'track' && { trackPoints: now.points }),
  };
  if (result === 'lost') return { ...day, status: 'lost', reason: whyLost(day) };
  if (day.stage === 3) return { ...day, status: 'won', reason: 'You won three sports in one day. Attendance is still 0%.' };
  if (day.oneStageOnly) return { ...day, status: 'won', reason: 'Two chases, one bat, zero classes attended.' };
  const stage = day.stage === 1 ? 2 : 3;
  return { ...day, stage, now: sportOf(stage, day.random) };
}

const LOST_TO_DOG = 3;

function whyLost({ now, blockedShots }: MatchDay): string {
  if (now.sport === 'cricket' && blockedShots >= LOST_TO_DOG) return 'You kept hitting it to the opposition. One of them has a tail.';
  if (now.sport === 'cricket') return `${now.runs} runs. The NSUT batch group has the replay.`;
  if (now.sport === 'football') return `${now.saves} saves. The net made more friends than you did.`;
  return now.timeLeft > 0 ? 'You finished the lap, but forgot the coins.' : 'The groundsman locked up before you finished.';
}

const SCORES = {
  won: 600,
  extraRun: { each: 10, most: 100 },
  extraSave: { each: 50, most: 100 },
  trackPoint: { each: 0.2, most: 200 },
  finishedStage: 150,
} as const;

/** 0 to 1000. */
export function score({ status, stage, oneStageOnly, extraRuns, extraSaves, trackPoints }: MatchDay): number {
  if (status !== 'won') return oneStageOnly ? 0 : (stage - 1) * SCORES.finishedStage;
  const bonus = (amount: number, { each, most }: { each: number; most: number }) => Math.min(most, amount * each);
  return Math.round(
    SCORES.won + bonus(extraRuns, SCORES.extraRun) + bonus(extraSaves, SCORES.extraSave) + bonus(trackPoints, SCORES.trackPoint),
  );
}

export function titleFor({ status, blockedShots }: MatchDay): 'won' | 'dog' | 'lost' {
  if (status === 'won') return 'won';
  return blockedShots >= LOST_TO_DOG ? 'dog' : 'lost';
}
