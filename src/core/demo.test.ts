import { describe, expect, it } from 'vitest';
import { attendanceOf } from './attendance';
import { copyInMemory, cueFor, demoProgress, isDemoLink } from './demo';
import { DIMENSIONS } from './dimensions';
import type { MissionInfo } from './mission';

const ids = DIMENSIONS.map(({ id }) => id);
const playable = (...folders: string[]) => folders.map((id) => ({ id, status: 'playable' }) as MissionInfo);

describe('the hidden switch', () => {
  it.each([
    ['?demo', true],
    ['?mission=apj&demo', true],
    ['', false],
    ['?mission=demo', false],
  ])('%s turns Demo Mode on: %s', (link, isOn) => {
    expect(isDemoLink(link)).toBe(isOn);
  });
});

describe('a demo', () => {
  it.each([9, 8, 7, 5, 4, 2, 1])('with %s playable Dimensions starts one win short', (count) => {
    const missions = playable(...ids.slice(0, count));
    const { won } = demoProgress(missions);
    expect(attendanceOf(missions, won)).toMatchObject({ isEnough: false, winsLeft: 1 });
  });

  it('leaves DoD for the judge to win, and counts APJ as won so it can be lost on purpose', () => {
    const missions = playable(...ids);
    const { won } = demoProgress(missions);
    expect(won).toHaveLength(6);
    expect(won).toContain('apj');
    expect(won).not.toContain('dod');
    expect(attendanceOf(missions, [...won, 'dod'])).toMatchObject({ isEnough: true, percent: 77 });
  });

  it('still leaves DoD to win when few Missions are ready', () => {
    expect(demoProgress(playable('hostel', 'dod', 'canteen', 'apj')).won).toEqual(['apj', 'hostel']);
  });

  it('never counts a teaser or the sample as won', () => {
    const teaser = { id: 'apj', status: 'teaser' } as MissionInfo;
    expect(demoProgress([teaser, ...playable('sample', 'canteen', 'dod')]).won).toEqual(['canteen']);
  });

  it('has nothing won when nothing is playable yet', () => {
    expect(demoProgress(playable('sample'))).toEqual({ aura: 0, won: [], titles: {} });
  });

  it('starts with the Aura of those first wins', () => {
    expect(demoProgress(playable(...ids)).aura).toBe(3000);
  });
});

describe('a cue', () => {
  const press = { key: 'P', shiftKey: true, ctrlKey: false, altKey: false, metaKey: false };

  it.each([
    ['Q', 'quiz'],
    ['P', 'potato'],
    ['R', 'raid'],
    ['p', 'potato'], // with Caps Lock on
    ['X', undefined],
  ])('Shift and %s starts %s', (key, event) => {
    expect(cueFor({ ...press, key })).toBe(event);
  });

  it('needs Shift, and leaves the browser shortcuts alone', () => {
    expect(cueFor({ ...press, shiftKey: false })).toBeUndefined();
    expect(cueFor({ ...press, key: 'R', ctrlKey: true })).toBeUndefined();
    expect(cueFor({ ...press, key: 'R', metaKey: true })).toBeUndefined();
  });
});

describe('a copy of the save in memory', () => {
  it('starts from the real save and never changes it', () => {
    const real = new Map([['player', 'Tester']]);
    const copy = copyInMemory({
      getItem: (name) => real.get(name) ?? null,
      setItem: (name, text) => void real.set(name, text),
    });
    expect(copy.getItem('player')).toBe('Tester');
    copy.setItem('player', 'Judge');
    copy.setItem('progress', 'demo');
    expect(copy.getItem('player')).toBe('Judge');
    expect(copy.getItem('progress')).toBe('demo');
    expect([...real]).toEqual([['player', 'Tester']]);
  });
});
