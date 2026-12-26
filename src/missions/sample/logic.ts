// The rules of the Mission. No Phaser here, so they can be tested without opening the game.

import type { Stage } from '../../core/mission';

export interface Lecture {
  readonly stage: Stage;
  /** 0 is asleep, 100 is wide awake. */
  readonly energy: number;
  /** Milliseconds until the bell. */
  readonly timeLeft: number;
  readonly status: 'playing' | 'won' | 'lost';
  readonly stagesPassed: number;
  /** Energy left at the end of each stage, added up. */
  readonly energySaved: number;
  readonly oneStageOnly: boolean;
}

const FULL_ENERGY = 100;
const STAGE_MS = 8000;
const PINCH_ENERGY = 12;
/** Energy lost each second. */
const BOREDOM: Record<Stage, number> = { 1: 25, 2: 35, 3: 45 };

export function newLecture(stage: Stage, oneStageOnly: boolean): Lecture {
  return {
    stage,
    energy: FULL_ENERGY,
    timeLeft: STAGE_MS,
    status: 'playing',
    stagesPassed: 0,
    energySaved: 0,
    oneStageOnly,
  };
}

export function pinch(lecture: Lecture): Lecture {
  if (lecture.status !== 'playing') return lecture;
  return { ...lecture, energy: Math.min(FULL_ENERGY, lecture.energy + PINCH_ENERGY) };
}

export function tick(lecture: Lecture, ms: number): Lecture {
  if (lecture.status !== 'playing') return lecture;

  const drain = BOREDOM[lecture.stage] / 1000;
  const msUntilAsleep = lecture.energy / drain;

  // The bell is checked first, so a tie counts as a win.
  if (ms >= lecture.timeLeft && msUntilAsleep >= lecture.timeLeft) {
    return passStage(lecture, lecture.energy - drain * lecture.timeLeft);
  }
  if (ms >= msUntilAsleep) return { ...lecture, energy: 0, status: 'lost' };
  return { ...lecture, energy: lecture.energy - drain * ms, timeLeft: lecture.timeLeft - ms };
}

function passStage(lecture: Lecture, energyLeft: number): Lecture {
  const passed = {
    ...lecture,
    stagesPassed: lecture.stagesPassed + 1,
    energySaved: lecture.energySaved + energyLeft,
  };
  if (lecture.oneStageOnly || lecture.stage === 3) {
    return { ...passed, energy: energyLeft, timeLeft: 0, status: 'won' };
  }
  return {
    ...passed,
    stage: lecture.stage === 1 ? 2 : 3,
    energy: FULL_ENERGY,
    timeLeft: STAGE_MS,
  };
}

/** Winning gives 400, plus up to 600 for staying wide awake. Losing gives 100 a stage passed. */
export function score(lecture: Lecture): number {
  if (lecture.status !== 'won') return lecture.stagesPassed * 100;
  return 400 + 6 * (lecture.energySaved / lecture.stagesPassed);
}
