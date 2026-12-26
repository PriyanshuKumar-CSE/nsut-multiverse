import { describe, expect, it } from 'vitest';
import { attendanceOf, bestTitles } from './attendance';
import { DIMENSIONS } from './dimensions';
import type { MissionInfo } from './mission';
import type { Progress } from './progress';

const ids = DIMENSIONS.map(({ id }) => id);
const mission = (id: string, status: MissionInfo['status'] = 'playable') =>
  ({ id, status, titles: { won: `${id} winner`, lost: `${id} loser` } }) as unknown as MissionInfo;
const playable = (count: number) => ids.slice(0, count).map((id) => mission(id));

describe('Attendance', () => {
  it.each([
    [9, 7],
    [8, 6],
    [7, 6],
    [5, 4],
    [4, 3],
    [1, 1],
  ])('with %s playable Dimensions, needs %s wins', (count, needed) => {
    const missions = playable(count);
    expect(attendanceOf(missions, ids.slice(0, needed - 1))).toMatchObject({ isEnough: false, winsLeft: 1 });
    expect(attendanceOf(missions, ids.slice(0, needed))).toMatchObject({ isEnough: true, winsLeft: 0 });
  });

  it('counts only playable Dimensions', () => {
    const missions = [mission('canteen'), mission('hostel'), mission('dod', 'teaser'), mission('sample')];
    // Won before it became a teaser, not a Dimension, and no longer in the game.
    expect(attendanceOf(missions, ['dod', 'sample', 'blocks'])).toMatchObject({ won: 0, playable: 2, percent: 0 });
    expect(attendanceOf(missions, ['canteen', 'dod'])).toMatchObject({ won: 1, playable: 2, percent: 50 });
  });

  it('is never enough when nothing is playable yet', () => {
    expect(attendanceOf([mission('sample')], ['sample'])).toEqual({
      won: 0,
      playable: 0,
      percent: 0,
      isEnough: false,
      winsLeft: 0,
    });
  });

  it('is shown in whole numbers', () => {
    expect(attendanceOf(playable(9), ids.slice(0, 7)).percent).toBe(77);
  });
});

describe('best Titles', () => {
  const progress = (titles: Progress['titles']): Progress => ({ aura: 0, won: [], titles });

  it('are the ones each Mission lists first', () => {
    const titles = { canteen: ['lost', 'won'], hostel: ['lost'], apj: ['won'] };
    const missions = [mission('canteen'), mission('hostel'), mission('apj')];
    expect(bestTitles(missions, progress(titles), 3)).toEqual(['canteen winner', 'apj winner', 'hostel loser']);
    expect(bestTitles(missions, progress(titles), 1)).toEqual(['canteen winner']);
  });

  it('leave out the sample, which is not a Dimension', () => {
    expect(bestTitles([mission('sample')], progress({ sample: ['won'] }), 3)).toEqual([]);
  });

  it('leave out Titles that no longer exist', () => {
    expect(bestTitles([mission('canteen')], progress({ canteen: ['renamed'], gone: ['won'] }), 3)).toEqual([]);
  });
});
