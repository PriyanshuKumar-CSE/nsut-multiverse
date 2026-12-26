import type { MissionInfo } from './mission';

export interface Dimension {
  /** Same as its Mission's folder name. */
  readonly id: string;
  /** Shown on its sign in the Hub. */
  readonly sign: string;
  readonly colour: number;
  /** Shown while its Mission isn't ready. */
  readonly excuse: string;
}

export const DIMENSIONS: readonly Dimension[] = [
  { id: 'hostel', sign: 'HOSTEL', colour: 0xff9f5a, excuse: 'The warden has locked this Dimension until morning.' },
  { id: 'blocks', sign: 'BLOCKS', colour: 0x5ac8ff, excuse: 'Class is cancelled. You found out after climbing four floors.' },
  { id: 'end-sems', sign: 'END SEMS', colour: 0xff5a7a, excuse: 'The question paper is still being photocopied.' },
  { id: 'ground', sign: 'GROUND', colour: 0x8be35a, excuse: 'The ground is booked. By a dog.' },
  { id: 'apj', sign: 'APJ', colour: 0xffd84d, excuse: 'Room changed. New room to be announced. Eventually.' },
  { id: 'tnp', sign: 'TnP', colour: 0x7df9c9, excuse: 'This Dimension has shortlisted other candidates.' },
  { id: 'society', sign: 'SOCIETY', colour: 0xd58aff, excuse: 'It will be ready by tomorrow. They said that yesterday.' },
  { id: 'canteen', sign: 'CANTEEN', colour: 0xffb84d, excuse: 'Your order is coming in two minutes. It has been an hour.' },
  { id: 'dod', sign: 'DoD', colour: 0xff8ad1, excuse: 'The design is on version final_FINAL_v27.' },
];

/** The Mission behind a Portal, or nothing if it isn't ready to play. */
export function playableMission(
  dimensionId: string,
  missions: readonly MissionInfo[],
): MissionInfo | undefined {
  return missions.find(({ id, status }) => id === dimensionId && status === 'playable');
}
