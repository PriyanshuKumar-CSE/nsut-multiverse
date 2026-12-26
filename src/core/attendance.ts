import { DIMENSIONS, playableMission } from './dimensions';
import type { MissionInfo } from './mission';
import type { Progress } from './progress';

// The rules for the Final Portal. No Phaser here.

/** The share of playable Dimensions that must be won. */
export const NEEDED = 0.75;

export interface Attendance {
  readonly won: number;
  /** How many Dimensions can be played at the moment. */
  readonly playable: number;
  /** Rounded down, so it never looks better than it is. */
  readonly percent: number;
  /** True when the Final Portal is open. */
  readonly isEnough: boolean;
  readonly winsLeft: number;
}

/** Counts won Dimensions out of the playable ones only. */
export function attendanceOf(missions: readonly MissionInfo[], wonIds: readonly string[]): Attendance {
  const playableIds = DIMENSIONS.map(({ id }) => id).filter((id) => playableMission(id, missions));
  const playable = playableIds.length;
  const won = playableIds.filter((id) => wonIds.includes(id)).length;
  const needed = Math.ceil(playable * NEEDED);
  return {
    won,
    playable,
    percent: playable === 0 ? 0 : Math.floor((won / playable) * 100),
    isEnough: playable > 0 && won >= needed,
    winsLeft: Math.max(0, needed - won),
  };
}

/** The player's best Title from each Dimension, best first. Missions list their Titles best first. */
export function bestTitles(
  missions: readonly MissionInfo[],
  { titles }: Progress,
  count: number,
): string[] {
  return missions
    .filter(({ id }) => DIMENSIONS.some((dimension) => dimension.id === id))
    .flatMap((mission) =>
      Object.entries(mission.titles)
        .map(([titleId, text], rank) => ({ titleId, text, rank }))
        .filter(({ titleId }) => titles[mission.id]?.includes(titleId))
        .slice(0, 1),
    )
    .sort((a, b) => a.rank - b.rank)
    .slice(0, count)
    .map(({ text }) => text);
}
